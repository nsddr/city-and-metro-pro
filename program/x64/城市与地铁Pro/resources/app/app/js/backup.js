'use strict';
// 存档自动备份（本地增强）：每次保存/导入成功后，把存档文件写入本机备份目录。
// 两种后端（按优先级自动选择）：
//   1. server —— 通过本地启动器 serve.mjs 运行时，自动写入 %LOCALAPPDATA%\city-and-metro（首次保存时创建，无需授权）；
//   2. folder —— 其他环境（如在线网址）下，用 File System Access API 写入玩家选择的文件夹（可选网盘同步目录）。
// 保留策略：手动 / 导入 / 升级前备份永久保留；自动备份每个进度只保留最近 KEEP_AUTO 份。
// 同时：把存档索引镜像到 IndexedDB（localStorage 丢失时可恢复），并请求浏览器持久存储。
(function (CM) {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    CM.Backup = { supported: false, init: function () { return Promise.resolve(); }, status: function () { return {}; }, onChange: function () { return function () {}; } };
    return;
  }

  const P = (CM.CFG && CM.CFG.saves && CM.CFG.saves.prefix) || 'cm1.';
  const IDX = P + 'index';
  const CONF_KEY = P + 'backup';
  const DB_NAME = 'city-metro-backup', STORE = 'kv';
  const MANIFEST = 'city-metro-backups.json';
  const KEEP_AUTO = 10;
  const SERVER_BASE = '/__backup';
  const SUPPORTED = typeof window.showDirectoryPicker === 'function';
  const listeners = new Set();

  // ---------------- IndexedDB（保存文件夹句柄与索引镜像） ----------------
  let dbp = null;
  function openKV() {
    if (dbp) return dbp;
    dbp = new Promise(function (resolve) {
      let done = false;
      const fail = function () { if (done) return; done = true; clearTimeout(timer); resolve(null); };
      const timer = setTimeout(fail, 4000);
      let req;
      try { req = indexedDB.open(DB_NAME, 1); } catch (e) { fail(); return; }
      req.onupgradeneeded = function () { if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE); };
      req.onsuccess = function () { if (done) { try { req.result.close(); } catch (e) { /* ignore */ } return; } done = true; clearTimeout(timer); resolve(req.result); };
      req.onerror = req.onblocked = fail;
    });
    return dbp;
  }
  function kvOp(mode, fn) {
    return openKV().then(function (db) {
      if (!db) return undefined;
      return new Promise(function (resolve, reject) {
        let done = false, result;
        const finish = function (err) { if (done) return; done = true; clearTimeout(timer); if (err) reject(err); else resolve(result); };
        const timer = setTimeout(function () { finish(new Error('IndexedDB 超时')); }, 5000);
        let tx;
        try {
          tx = db.transaction(STORE, mode);
          tx.oncomplete = function () { finish(); };
          tx.onabort = tx.onerror = function () { finish(tx.error || new Error('IndexedDB 事务中止')); };
          const req = fn(tx.objectStore(STORE));
          req.onsuccess = function () { result = req.result; };
        } catch (e) { finish(e); }
      });
    });
  }
  const kvGet = function (key) { return kvOp('readonly', function (st) { return st.get(key); }).catch(function () { return undefined; }); };
  const kvSet = function (key, value) { return kvOp('readwrite', function (st) { return st.put(value, key); }).catch(function () { return undefined; }); };
  const kvDel = function (key) { return kvOp('readwrite', function (st) { return st.delete(key); }).catch(function () { return undefined; }); };

  // ---------------- 配置 ----------------
  function readConf() {
    try {
      const o = JSON.parse(localStorage.getItem(CONF_KEY) || 'null');
      if (o && typeof o === 'object' && !Array.isArray(o)) return o;
    } catch (e) { /* ignore */ }
    return {};
  }
  let conf = readConf();
  if (typeof conf.enabled !== 'boolean') conf.enabled = true;
  if (typeof conf.serverEnabled !== 'boolean') conf.serverEnabled = true;
  function writeConf() {
    try { localStorage.setItem(CONF_KEY, JSON.stringify(conf)); } catch (e) { /* ignore */ }
  }

  // ---------------- 状态 ----------------
  let handle = null;               // FileSystemDirectoryHandle（folder 模式）
  let mode = null;                 // 'server' | 'folder' | null
  let serverAvailable = false, serverDir = '';
  let status = 'off';              // off | active | needs-permission | unsupported
  let persistState = 'unknown';    // granted | denied | unsupported | unknown
  let recoveredIndex = false;
  let busy = false;
  let tail = Promise.resolve();
  const pending = new Map();       // folder 模式下等待重新授权的存档（每个进度保留最新一份）
  let mirrorTimer = null;
  let initPromise = null;
  // server 模式下的断线自愈：服务被关闭时不再只报「Failed to fetch」，而是提示如何恢复；
  // 断线期间保存的存档先排队，服务恢复后自动补写（每个进度只留最新一份，避免重复写入旧存档）
  let serverDown = false;
  let probeTimer = null;
  const pendingServer = new Map();
  const SERVER_DOWN_MSG = '本机备份服务已停止（Start-Server.cmd 窗口被关闭或服务异常退出）。存档仍安全保存在浏览器中；重新双击 Start-Server.cmd 后会自动补写遗漏的备份。';

  function emit() {
    for (const fn of listeners) { try { fn(); } catch (e) { console.error(e); } }
  }

  // ---------------- 本机备份服务探测与断线自愈 ----------------
  async function probeServer() {
    try {
      if (typeof fetch !== 'function' || typeof AbortController !== 'function') return false;
      const ctl = new AbortController();
      const t = setTimeout(function () { ctl.abort(); }, 1500);
      let res;
      try { res = await fetch(SERVER_BASE + '/info', { cache: 'no-store', signal: ctl.signal }); }
      finally { clearTimeout(t); }
      if (!res.ok) return false;
      const info = await res.json();
      if (info && info.ok && typeof info.dir === 'string') { serverAvailable = true; serverDir = info.dir; return true; }
      return false;
    } catch (e) { return false; }
  }
  function markServerDown() {
    serverAvailable = false;
    if (!serverDown) { serverDown = true; emit(); }
    startProbeLoop();
  }
  function markServerUp() {
    serverAvailable = true;
    if (serverDown) { serverDown = false; emit(); }
  }
  function startProbeLoop() {
    if (probeTimer || typeof setInterval !== 'function') return;
    probeTimer = setInterval(async function () {
      if (await probeServer()) {
        stopProbeLoop();
        markServerUp();
        await flushPendingServer();
        emit();
      }
    }, 15000);
  }
  function stopProbeLoop() { if (probeTimer && typeof clearInterval === 'function') { clearInterval(probeTimer); probeTimer = null; } }
  async function flushPendingServer() {
    if (!pendingServer.size) return;
    if (mode !== 'server') { pendingServer.clear(); return; }
    for (const info of Array.from(pendingServer.values())) {
      try {
        const o = await serverPost('/save', { gameId: info.gameId, name: info.name, kind: info.kind, savedAt: info.savedAt, text: info.text });
        conf.lastBackupAt = Date.now(); conf.lastFile = o.file || ''; conf.lastError = ''; writeConf();
        if (pendingServer.get(info.gameId) === info) pendingServer.delete(info.gameId);
      } catch (e) {
        conf.lastError = errText(e); writeConf();
        if (e && e.message === SERVER_DOWN_MSG) break;   // 服务又断了：保留队列，等下一轮探测
      }
    }
    emit();
  }
  function enqueue(work) {
    const next = tail.then(work, work);
    tail = next.then(function () {}, function () {});
    return next;
  }
  function errText(e) { return (e && e.message) || String(e || '未知错误'); }
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function stamp(ms) {
    const d = new Date(ms || Date.now());
    return d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '-' + pad2(d.getHours()) + pad2(d.getMinutes()) + pad2(d.getSeconds());
  }
  function kindLabel(kind) { return kind === 'auto' ? '自动' : kind === 'import' ? '导入' : kind === 'backup' ? '升级前备份' : '手动'; }

  // ---------------- 初始化 ----------------
  function init() {
    if (initPromise) return initPromise;
    initPromise = (async function () {
      // 1) 持久存储：降低浏览器在空间紧张时自动清理站点数据的概率
      try {
        if (navigator.storage && navigator.storage.persisted) {
          let p = await navigator.storage.persisted();
          if (!p && navigator.storage.persist) { try { p = await navigator.storage.persist(); } catch (e) { /* ignore */ } }
          persistState = p ? 'granted' : 'denied';
        } else persistState = 'unsupported';
      } catch (e) { persistState = 'unknown'; }

      // 2) 索引镜像恢复：localStorage 被清但 IndexedDB 还在时，恢复存档索引
      try {
        const mirror = await kvGet('indexMirror');
        let cur = null;
        try { cur = localStorage.getItem(IDX); } catch (e) { /* ignore */ }
        if (mirror && typeof mirror === 'string') {
          if (cur == null) {
            try {
              const o = JSON.parse(mirror);
              if (o && typeof o === 'object' && o.games && typeof o.games === 'object' && o.slots && typeof o.slots === 'object' && !Array.isArray(o.games) && !Array.isArray(o.slots)) {
                localStorage.setItem(IDX, mirror);
                recoveredIndex = true;
              }
            } catch (e) { /* ignore */ }
          } else if (cur !== mirror) {
            kvSet('indexMirror', cur);
          }
        } else if (cur) {
          kvSet('indexMirror', cur);
        }
      } catch (e) { /* ignore */ }

      // 3) 探测本地启动器的本机备份服务（仅通过 serve.mjs 访问时可用）
      await probeServer();

      // 4) 恢复上次选择的文件夹句柄（folder 模式优先，因为这是用户明确选择过的）
      if (SUPPORTED) {
        try {
          const saved = await kvGet('dir');
          if (saved && typeof saved.queryPermission === 'function') handle = saved;
        } catch (e) { handle = null; }
      }
      if (handle && conf.enabled !== false) {
        conf.folderName = handle.name || conf.folderName || '';
        let perm = 'prompt';
        try { perm = await handle.queryPermission({ mode: 'readwrite' }); } catch (e) { /* ignore */ }
        mode = 'folder';
        status = perm === 'granted' ? 'active' : 'needs-permission';
        return;
      }
      if (serverAvailable && conf.serverEnabled !== false) {
        mode = 'server'; status = 'active';
        return;
      }
      status = (SUPPORTED || serverAvailable) ? 'off' : 'unsupported';
    })();
    return initPromise;
  }

  async function queryPerm() {
    if (!handle) return 'denied';
    try { return await handle.queryPermission({ mode: 'readwrite' }); } catch (e) { return 'prompt'; }
  }

  // ---------------- folder 模式：文件读写 ----------------
  function safeName(s) {
    return String(s || '存档').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/[. ]+$/g, '').trim().slice(0, 40) || '存档';
  }
  async function readManifest(dir) {
    try {
      const fh = await dir.getFileHandle(MANIFEST);
      const file = await fh.getFile();
      const o = JSON.parse(await file.text());
      if (o && typeof o === 'object' && Array.isArray(o.entries)) return o;
    } catch (e) { /* 首次备份或清单损坏 */ }
    return { app: 'city-metro', version: 1, entries: [] };
  }
  async function writeTextFile(dir, name, text) {
    const fh = await dir.getFileHandle(name, { create: true });
    const w = await fh.createWritable();
    try { await w.write(text); await w.close(); }
    catch (e) { try { await w.abort(); } catch (e2) { /* ignore */ } throw e; }
  }
  // 写入一份存档并维护清单；手动/导入备份永久保留，自动备份每个进度只保留最近 KEEP_AUTO 份
  async function writeBackup(dir, info) {
    const manifest = await readManifest(dir);
    const base = safeName(info.name) + '_' + stamp(info.savedAt) + '_' + kindLabel(info.kind);
    let file = base + '.cmsave.json';
    const used = new Set(manifest.entries.map(function (e) { return e.file; }));
    if (used.has(file)) {
      let n = 2;
      while (used.has(base + '_' + n + '.cmsave.json')) n++;
      file = base + '_' + n + '.cmsave.json';
    }
    await writeTextFile(dir, file, info.text);
    manifest.entries.push({ gameId: info.gameId, name: info.name || '存档', file: file, savedAt: info.savedAt || Date.now(), size: info.text.length, kind: info.kind || 'manual' });
    const autos = manifest.entries.filter(function (e) { return e.gameId === info.gameId && e.kind === 'auto'; }).sort(function (a, b) { return b.savedAt - a.savedAt; });
    const drop = autos.slice(KEEP_AUTO);
    for (const e of drop) {
      try { await dir.removeEntry(e.file); } catch (err) { /* 文件可能已被手动删除 */ }
    }
    if (drop.length) manifest.entries = manifest.entries.filter(function (e) { return !drop.includes(e); });
    manifest.updatedAt = Date.now();
    await writeTextFile(dir, MANIFEST, JSON.stringify(manifest, null, 2));
    return file;
  }

  // 备份文件夹里手动放入、或旧版本留下的 .cmsave.json 可能没有清单记录：列出时扫描目录补进清单（文件已不存在的条目不再列出）
  async function reconcileManifest(dir) {
    const manifest = await readManifest(dir);
    const iter = typeof dir.entries === 'function' ? dir.entries() : (typeof dir.values === 'function' ? dir.values() : null);
    if (!iter) return manifest;
    const names = new Set(); let changed = false;
    for await (const ent of iter) {
      const fname = Array.isArray(ent) ? ent[0] : (ent && ent.name);
      const fh = Array.isArray(ent) ? ent[1] : ent;
      if (!fname) continue;
      names.add(fname);
      if (!fname.endsWith('.cmsave.json') || manifest.entries.some(function (e) { return e.file === fname; })) continue;
      let text = '';
      try { const f = await fh.getFile(); text = await f.text(); } catch (e) { continue; }
      let name = fname.replace(/\.cmsave\.json$/, ''), gameId = 'imported:' + fname, kind = 'manual', savedAt = 0;
      const m = /_(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})_([^_]+?)(?:_\d+)?\.cmsave\.json$/.exec(fname);
      if (m) { const k = m[7]; kind = k === '自动' ? 'auto' : k === '导入' ? 'import' : k === '升级前' ? 'backup' : 'manual'; name = fname.slice(0, m.index) || name; }
      try {
        const env = JSON.parse(text);
        if (env && Number.isFinite(env.savedAt)) savedAt = env.savedAt;
        const body = env && typeof env.body === 'string' ? JSON.parse(env.body) : null;
        const meta = (body && body.meta) || {};
        if (meta.name) name = meta.name;
        if (meta.gameId) gameId = meta.gameId;
      } catch (e) { /* 损坏或非标准文件仍按文件名列出 */ }
      manifest.entries.push({ gameId, name: name || '存档', file: fname, savedAt: savedAt || Date.now(), size: text.length, kind, recovered: true });
      changed = true;
    }
    if (names.size) {
      const before = manifest.entries.length;
      manifest.entries = manifest.entries.filter(function (e) { return names.has(e.file); });
      if (manifest.entries.length !== before) changed = true;
    }
    if (changed) { manifest.updatedAt = Date.now(); try { await writeTextFile(dir, MANIFEST, JSON.stringify(manifest, null, 2)); } catch (e) { /* 清单写入失败不影响列出 */ } }
    return manifest;
  }

  // ---------------- server 模式：调用本地启动器的备份接口 ----------------
  async function serverPost(pathname, body) {
    const send = function () {
      return fetch(SERVER_BASE + pathname, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    };
    let res;
    try { res = await send(); }
    catch (e) {
      // 网络层失败（服务被关闭、端口变化）：先确认服务是否还在，在的话重试一次
      if (await probeServer()) {
        try { res = await send(); }
        catch (e2) { markServerDown(); throw new Error(SERVER_DOWN_MSG); }
      } else { markServerDown(); throw new Error(SERVER_DOWN_MSG); }
    }
    markServerUp();
    let o = null;
    try { o = await res.json(); } catch (e) { /* ignore */ }
    if (!res.ok || !o || !o.ok) throw new Error((o && o.error) || ('本机备份服务返回 HTTP ' + res.status));
    return o;
  }
  async function serverInfo() {
    let res;
    try { res = await fetch(SERVER_BASE + '/info', { cache: 'no-store' }); }
    catch (e) { if (!(await probeServer())) { markServerDown(); throw new Error(SERVER_DOWN_MSG); } res = await fetch(SERVER_BASE + '/info', { cache: 'no-store' }); }
    markServerUp();
    if (!res.ok) throw new Error('本机备份服务不可用（HTTP ' + res.status + '）');
    const o = await res.json();
    if (!o || !o.ok) throw new Error((o && o.error) || '本机备份服务返回无效数据');
    return o;
  }

  // ---------------- 对外操作 ----------------
  async function chooseFolder() {
    if (!SUPPORTED) return { ok: false, error: '当前浏览器不支持自动写入文件夹，请使用 Chrome / Edge，或通过本机启动器打开以启用 AppData 自动备份。' };
    if (busy) return { ok: false, error: '正在处理，请稍候' };
    let picked;
    try {
      picked = await window.showDirectoryPicker({ id: 'city-metro-backup', mode: 'readwrite' });
    } catch (e) {
      if (e && e.name === 'AbortError') return { ok: false, cancelled: true };
      // 浏览器不允许选择 AppData、Windows、程序目录等受保护的系统文件夹（会直接拒绝并报 SecurityError / 系统文件夹）
      const nm = (e && e.name) || '', msg = errText(e);
      if (e && (nm === 'SecurityError' || nm === 'NotAllowedError' || /system|系统|not allowed|denied/i.test(msg))) {
        return { ok: false, error: '浏览器不允许选择 AppData 等系统文件夹。想保存到 AppData 请改用上方的「AppData 本机备份」（会自动存到 AppData\\Local\\city-and-metro）；或者改选 D 盘、「文档」等其他文件夹。' };
      }
      return { ok: false, error: '无法打开文件夹：' + msg };
    }
    handle = picked; mode = 'folder';
    conf.enabled = true; conf.folderName = picked.name || ''; conf.lastError = ''; writeConf();
    status = 'active';
    try { await kvSet('dir', picked); } catch (e) { /* 句柄无法保存时本次会话仍可用 */ }
    emit();
    const r = await backupAll();
    if (r.ok) return r;
    return { ok: r.count > 0, count: r.count, failed: r.failed, error: r.error };
  }

  async function reauthorize() {
    if (!handle) return { ok: false, error: '尚未选择备份文件夹' };
    if (busy) return { ok: false, error: '正在处理，请稍候' };
    try {
      const p = await handle.requestPermission({ mode: 'readwrite' });
      if (p !== 'granted') { status = 'needs-permission'; emit(); return { ok: false, error: '未获得文件夹写入权限' }; }
    } catch (e) { return { ok: false, error: '授权失败：' + errText(e) }; }
    mode = 'folder'; status = 'active'; conf.enabled = true; conf.lastError = ''; writeConf(); emit();
    return backupAll();
  }

  async function enableServer() {
    if (!serverAvailable) return { ok: false, error: '本机备份服务不可用：请通过 Start-Server.cmd 启动后再试。' };
    if (busy) return { ok: false, error: '正在处理，请稍候' };
    conf.serverEnabled = true; conf.lastError = ''; writeConf();
    mode = 'server'; status = 'active'; emit();
    return backupAll();
  }

  async function disable() {
    pending.clear();
    pendingServer.clear();
    stopProbeLoop();
    serverDown = false;
    if (mode === 'server' || (!handle && serverAvailable)) {
      conf.serverEnabled = false; writeConf();
      mode = null; status = (SUPPORTED || serverAvailable) ? 'off' : 'unsupported';
      emit();
      return { ok: true };
    }
    handle = null; mode = null;
    try { await kvDel('dir'); } catch (e) { /* ignore */ }
    conf.enabled = false; conf.folderName = ''; conf.lastError = ''; writeConf();
    status = (SUPPORTED || serverAvailable) ? 'off' : 'unsupported';
    emit();
    return { ok: true };
  }

  // 备份当前浏览器中的全部存档（按保存时间从旧到新写入）
  async function backupAll() {
    if (busy) return { ok: false, error: '正在备份，请稍候' };
    if (status === 'needs-permission') return { ok: false, error: '需要重新授权备份文件夹' };
    if (mode === 'server') {
      if (!serverAvailable) {
        if (!(await probeServer())) { markServerDown(); return { ok: false, error: SERVER_DOWN_MSG }; }
        markServerUp();
      }
      busy = true; emit();
      let done = 0, failed = 0, lastErr = '';
      try {
        const games = CM.Save && CM.Save.list ? CM.Save.list() : [];
        const all = [];
        for (const g of games) for (const sl of g.slots) all.push(sl);
        all.sort(function (a, b) { return (a.savedAt || 0) - (b.savedAt || 0); });
        for (const sl of all) {
          try {
            const r = await CM.Save.slotText(sl.slotId);
            const o = await serverPost('/save', { gameId: sl.gameId, name: (r.meta && r.meta.name) || sl.name, kind: sl.kind, savedAt: sl.savedAt, text: r.text });
            conf.lastBackupAt = Date.now(); conf.lastFile = o.file || ''; done++;
          } catch (e) {
            failed++; lastErr = errText(e);
            if (e && e.message === SERVER_DOWN_MSG) break;   // 服务已断：剩余存档留给恢复后的补写
          }
        }
        if (!failed) await flushPendingServer();
        conf.lastError = failed ? lastErr : '';
        writeConf();
      } finally { busy = false; emit(); }
      return failed ? { ok: false, count: done, failed: failed, error: '已备份 ' + done + ' 个，' + failed + ' 个失败：' + (lastErr || '未知错误') } : { ok: true, count: done, failed: 0 };
    }
    if (!SUPPORTED || !handle) return { ok: false, error: '请先选择备份文件夹' };
    busy = true; emit();
    let done = 0, failed = 0, lastErr = '';
    try {
      const dir = handle;
      const games = CM.Save && CM.Save.list ? CM.Save.list() : [];
      const all = [];
      for (const g of games) for (const sl of g.slots) all.push(sl);
      all.sort(function (a, b) { return (a.savedAt || 0) - (b.savedAt || 0); });
      for (const sl of all) {
        try {
          if (status !== 'active') { failed++; lastErr = '需要重新授权备份文件夹'; break; }
          const r = await CM.Save.slotText(sl.slotId);
          const file = await enqueue(function () { return writeBackup(dir, { gameId: sl.gameId, name: (r.meta && r.meta.name) || sl.name, kind: sl.kind, savedAt: sl.savedAt, text: r.text }); });
          conf.lastBackupAt = Date.now(); conf.lastFile = file; done++;
        } catch (e) {
          failed++; lastErr = errText(e);
          if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) { status = 'needs-permission'; break; }
        }
      }
      // 等待授权期间排队的存档（尚未出现在浏览器存档列表中）一并补写
      if (failed === 0 && status === 'active' && pending.size) {
        for (const info of Array.from(pending.values())) {
          try {
            if (status !== 'active') { failed++; lastErr = '需要重新授权备份文件夹'; break; }
            const file = await enqueue(function () { return writeBackup(dir, info); });
            conf.lastBackupAt = Date.now(); conf.lastFile = file; done++;
            if (pending.get(info.gameId) === info) pending.delete(info.gameId);
          } catch (e) {
            failed++; lastErr = errText(e);
            if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) { status = 'needs-permission'; break; }
          }
        }
      }
      if (failed === 0) pending.clear();
      conf.lastError = failed ? lastErr : '';
      writeConf();
    } finally {
      busy = false; emit();
    }
    return failed ? { ok: false, count: done, failed: failed, error: '已备份 ' + done + ' 个，' + failed + ' 个失败：' + (lastErr || '未知错误') } : { ok: true, count: done, failed: 0 };
  }

  // Save.save / Save.importText 成功后的回调（不阻塞保存流程）
  function afterSave(info) {
    if (!info || typeof info.text !== 'string' || !info.text) return;
    if (info.kind === 'backup') return;
    if (mode === 'server' && status === 'active') {
      enqueue(async function () {
        try {
          const o = await serverPost('/save', { gameId: info.gameId, name: info.name, kind: info.kind, savedAt: info.savedAt, text: info.text });
          conf.lastBackupAt = Date.now(); conf.lastFile = o.file || ''; conf.lastError = ''; writeConf();
          if (pendingServer.get(info.gameId) === info) pendingServer.delete(info.gameId);
        } catch (e) {
          // 服务中断：这份存档排队等恢复后补写（同一进度只保留最新一份）
          if (e && e.message === SERVER_DOWN_MSG) pendingServer.set(info.gameId, info);
          conf.lastError = errText(e); writeConf();
        }
        emit();
      });
      return;
    }
    if (mode !== 'folder' || !handle) return;
    if (status === 'needs-permission') { pending.set(info.gameId, info); emit(); return; }
    if (status !== 'active') return;
    enqueue(async function () {
      if (status !== 'active') { pending.set(info.gameId, info); return; }
      try {
        const dir = handle;
        if (!dir) return;
        const perm = await queryPerm();
        if (perm !== 'granted') { status = 'needs-permission'; pending.set(info.gameId, info); emit(); return; }
        const file = await writeBackup(dir, info);
        conf.lastBackupAt = Date.now(); conf.lastFile = file; conf.lastError = ''; writeConf();
      } catch (e) {
        conf.lastError = errText(e); writeConf();
        if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError' || e.name === 'NotFoundError')) status = 'needs-permission';
      }
      emit();
    });
  }

  // 列出可用于恢复的备份（按备份时间从新到旧）
  async function listBackups() {
    try {
      if (mode === 'server' || (!handle && serverAvailable)) {
        const o = await serverInfo();
        serverDir = o.dir || serverDir;
        return { ok: true, dir: o.dir || serverDir, entries: (o.entries || []).slice().sort(function (a, b) { return (b.savedAt || 0) - (a.savedAt || 0); }) };
      }
      if (handle) {
        if (status === 'needs-permission') return { ok: false, error: '请先授权备份文件夹，再查看备份列表', entries: [] };
        const m = await reconcileManifest(handle);
        return { ok: true, dir: conf.folderName || handle.name || '', entries: m.entries.slice().sort(function (a, b) { return (b.savedAt || 0) - (a.savedAt || 0); }) };
      }
      return { ok: false, error: '尚未开启自动备份', entries: [] };
    } catch (e) { return { ok: false, error: errText(e), entries: [] }; }
  }

  // 读取一份备份的原文（用于「从备份恢复」）
  async function restoreEntry(entry) {
    if (!entry || typeof entry.file !== 'string') return { ok: false, error: '备份信息无效' };
    try {
      if (mode === 'server' || (!handle && serverAvailable)) {
        const res = await fetch(SERVER_BASE + '/file?name=' + encodeURIComponent(entry.file), { cache: 'no-store' });
        const text = await res.text();
        if (!res.ok) {
          let msg = 'HTTP ' + res.status;
          try { const o = JSON.parse(text); if (o && o.error) msg = o.error; } catch (e) { /* ignore */ }
          return { ok: false, error: '读取备份失败：' + msg };
        }
        return { ok: true, text: text };
      }
      if (handle) {
        const fh = await handle.getFileHandle(entry.file);
        const file = await fh.getFile();
        return { ok: true, text: await file.text() };
      }
      return { ok: false, error: '尚未开启自动备份' };
    } catch (e) { return { ok: false, error: '读取备份失败：' + errText(e) }; }
  }

  // 存档索引每次变化时调用：镜像到 IndexedDB
  function indexChanged(text) {
    if (typeof text !== 'string') return;
    clearTimeout(mirrorTimer);
    mirrorTimer = setTimeout(function () { kvSet('indexMirror', text); }, 60);
  }

  function getStatus() {
    return {
      supported: SUPPORTED,
      serverAvailable: serverAvailable,
      serverDown: serverDown,
      pendingServer: pendingServer.size,
      serverDir: serverDir,
      mode: mode,
      dirLabel: mode === 'server' ? serverDir : (conf.folderName || (handle && handle.name) || ''),
      folderName: conf.folderName || '',
      enabled: status === 'active' || status === 'needs-permission',
      active: status === 'active',
      status: status,
      lastBackupAt: conf.lastBackupAt || 0,
      lastFile: conf.lastFile || '',
      lastError: conf.lastError || '',
      persisted: persistState,
      busy: busy,
      pending: pending.size,
      recoveredIndex: recoveredIndex,
      keep: KEEP_AUTO,
    };
  }
  function onChange(fn) { listeners.add(fn); return function () { listeners.delete(fn); }; }

  CM.Backup = {
    supported: SUPPORTED,
    init: init,
    chooseFolder: chooseFolder,
    reauthorize: reauthorize,
    enableServer: enableServer,
    disable: disable,
    backupAll: backupAll,
    afterSave: afterSave,
    listBackups: listBackups,
    restoreEntry: restoreEntry,
    indexChanged: indexChanged,
    status: getStatus,
    onChange: onChange,
  };
})(window.CM);
