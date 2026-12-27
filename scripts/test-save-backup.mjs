// 存档自动备份（js/backup.js）的隔离测试：不读写真实浏览器数据。
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const source = await readFile(new URL('../js/backup.js', import.meta.url), 'utf8');
const fault = (name, message) => Object.assign(new Error(message || name), { name });

// 跨“刷新”共享的伪 IndexedDB 存储
function makeIDB() {
  const dbs = new Map();
  return {
    dbs,
    open(name) {
      const request = {};
      queueMicrotask(() => {
        const fresh = !dbs.has(name);
        if (fresh) dbs.set(name, new Map());
        const stores = dbs.get(name);
        const connection = {
          closed: false,
          close() { this.closed = true; },
          objectStoreNames: { contains: s => stores.has(s) },
          createObjectStore(s) { stores.set(s, new Map()); },
          transaction(store, mode) {
            assert.equal(stores.has(store), true, 'unknown store ' + store);
            const tx = { error: null };
            const map = stores.get(store);
            const op = (type, key, value) => {
              const req = {};
              queueMicrotask(() => {
                if (type === 'put') map.set(key, value);
                if (type === 'delete') map.delete(key);
                req.result = type === 'get' ? map.get(key) : key;
                req.onsuccess?.();
                tx.oncomplete?.();
              });
              return req;
            };
            tx.objectStore = () => ({ get: k => op('get', k), put: (v, k) => op('put', k, v), delete: k => op('delete', k) });
            return tx;
          },
        };
        request.result = connection;
        if (fresh) request.onupgradeneeded?.();
        request.onsuccess?.();
      });
      return request;
    },
  };
}

function makeDir(name) {
  const files = new Map();
  const dir = {
    name, files, perm: 'granted',
    async queryPermission() { return dir.perm; },
    async requestPermission() { dir.perm = 'granted'; return 'granted'; },
    async getFileHandle(file, opts) {
      if (!files.has(file)) {
        if (opts && opts.create) files.set(file, ''); else throw fault('NotFoundError', 'file not found: ' + file);
      }
      return {
        async getFile() { const t = files.get(file); return { text: async () => t, size: t.length }; },
        async createWritable() {
          let buf = '';
          return { async write(s) { buf += s; }, async close() { files.set(file, buf); }, async abort() {} };
        },
      };
    },
    async removeEntry(file) { if (!files.delete(file)) throw fault('NotFoundError'); },
  };
  return dir;
}

function makeEnv(shared, opts = {}) {
  const memory = shared.memory || (shared.memory = new Map());
  const indexedDB = shared.indexedDB || (shared.indexedDB = makeIDB());
  const localStorage = {
    getItem: k => memory.get(k) ?? null,
    setItem(k, v) { memory.set(k, String(v)); },
    removeItem: k => memory.delete(k),
  };
  const ctx = {
    CM: { CFG: { saves: { prefix: 'cm1.' } } }, console, indexedDB, localStorage,
    navigator: { storage: { persisted: async () => !!opts.persisted, persist: async () => opts.persist !== false } },
    setTimeout, clearTimeout, Promise, Date, JSON, Math, Set, Map, Error, Object, Array, String, Number, Boolean,
    document: {},
  };
  ctx.window = ctx;
  ctx.window.showDirectoryPicker = opts.unsupported ? undefined : async () => { if (opts.pickCancel) throw fault('AbortError'); return shared.dir; };
  vm.createContext(ctx);
  vm.runInContext(source, ctx, { filename: 'backup.js' });
  return ctx.CM;
}

function fakeSave(initial) {
  const slots = initial.slice();
  return {
    slots,
    list() {
      const games = new Map();
      for (const s of slots) { let g = games.get(s.gameId); if (!g) games.set(s.gameId, g = { gameId: s.gameId, slots: [] }); g.slots.push(s); }
      return [...games.values()].map(g => ({ ...g, slots: g.slots.slice().sort((a, b) => b.savedAt - a.savedAt) }));
    },
    async slotText(slotId) { const s = slots.find(x => x.slotId === slotId); if (!s) throw new Error('存档不存在'); return { meta: { name: s.name }, text: s.text }; },
  };
}

const wait = ms => new Promise(r => setTimeout(r, ms));
async function until(cond, label) {
  for (let i = 0; i < 200; i++) { if (cond()) return; await wait(10); }
  throw new Error('timeout: ' + label);
}
const readManifest = dir => JSON.parse(dir.files.get('city-metro-backups.json'));
const stamp = ms => {
  const d = new Date(ms), p = n => (n < 10 ? '0' : '') + n;
  return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
};

// 1) 初始化：无文件夹句柄 → off；请求持久存储；不支持的环境给出明确状态
{
  const shared = {};
  const CM1 = makeEnv(shared, { persisted: false, persist: true });
  const B = CM1.Backup;
  await B.init();
  assert.equal(B.status().status, 'off');
  assert.equal(B.status().supported, true);
  assert.equal(B.status().persisted, 'granted');
  const CM2 = makeEnv({}, { unsupported: true });
  const U = CM2.Backup;
  await U.init();
  assert.equal(U.status().status, 'unsupported');
  assert.equal(U.status().supported, false);
  assert.equal((await U.chooseFolder()).ok, false);
  assert.match((await U.chooseFolder()).error, /不支持/);
  console.log('PASS backup: init / persistent storage / unsupported browser');
}

// 2) 选择文件夹：备份全部存档；afterSave 自动写入；超过保留份数自动清理
{
  const shared = { dir: makeDir('我的备份') };
  const CM = makeEnv(shared);
  const S = fakeSave([
    { slotId: 'g1.a1', gameId: 'g1', name: '广州进度', kind: 'auto', savedAt: 1000, text: '{"v":"a1"}' },
    { slotId: 'g1.m1', gameId: 'g1', name: '广州进度', kind: 'manual', savedAt: 2000, text: '{"v":"m1"}' },
    { slotId: 'g2.a1', gameId: 'g2', name: '北京/进度', kind: 'auto', savedAt: 1500, text: '{"v":"b1"}' },
  ]);
  CM.Save = S;
  const B = CM.Backup;
  await B.init();
  assert.equal((await B.chooseFolder()).ok, true);
  assert.equal(B.status().status, 'active');
  assert.equal(B.status().folderName, '我的备份');
  const dir = shared.dir;
  let m = readManifest(dir);
  assert.equal(m.entries.length, 3);
  assert.ok(dir.files.has('广州进度_' + stamp(2000) + '_手动.cmsave.json'), 'manual file name uses local time stamp');
  assert.ok(dir.files.has('北京_进度_' + stamp(1500) + '_自动.cmsave.json'), 'unsafe filename characters are sanitized');
  assert.equal([...dir.files.keys()].filter(f => f.endsWith('.cmsave.json')).length, 3);

  // 自动保存连续写入：自动备份每个进度只保留最近 10 份；手动/导入备份永久保留
  for (let i = 0; i < 10; i++) {
    B.afterSave({ gameId: 'g1', name: '广州进度', kind: 'auto', savedAt: 10000 + i * 1000, text: '{"v":"auto' + i + '"}' });
  }
  await until(() => readManifest(dir).entries.filter(e => e.gameId === 'g1').length === 11 && [...dir.files.keys()].filter(f => f.endsWith('.cmsave.json')).length === 12, 'retention');
  m = readManifest(dir);
  const g1 = m.entries.filter(e => e.gameId === 'g1').sort((a, b) => a.savedAt - b.savedAt);
  assert.equal(g1.length, 11, '10 auto backups + 1 manual backup');
  assert.equal(g1.filter(e => e.kind === 'auto').length, 10);
  assert.equal(g1.filter(e => e.kind === 'manual').length, 1, 'manual backups are never pruned');
  assert.equal(g1.find(e => e.kind === 'auto').savedAt, 10000, 'oldest auto backup is pruned');
  assert.ok(dir.files.has('广州进度_' + stamp(2000) + '_手动.cmsave.json'), 'manual backup file is kept');
  assert.ok(!dir.files.has('广州进度_' + stamp(1000) + '_自动.cmsave.json'), 'oldest auto backup file is removed');
  // 被清理的文件必须真实从文件夹删除
  const diskFiles = [...dir.files.keys()].filter(f => f.endsWith('.cmsave.json'));
  assert.equal(diskFiles.length, m.entries.length);
  for (const e of m.entries) assert.ok(dir.files.has(e.file), 'manifest entry file exists: ' + e.file);
  assert.equal(B.status().lastError, '');
  assert.ok(B.status().lastBackupAt > 0);

  // 备份列表与恢复读取
  const lb = await B.listBackups();
  assert.equal(lb.ok, true);
  assert.equal(lb.entries.length, 12);
  assert.ok(lb.entries[0].savedAt >= lb.entries[1].savedAt, 'entries sorted newest first');
  const first = lb.entries.find(e => e.kind === 'manual');
  const rr = await B.restoreEntry(first);
  assert.equal(rr.ok, true);
  assert.equal(rr.text, '{"v":"m1"}');
  assert.equal((await B.restoreEntry({ file: '不存在.cmsave.json' })).ok, false);
  console.log('PASS backup: folder backup, filename sanitizing, auto-only retention, restore listing');
}

// 3) 刷新后重新授权：权限为 prompt → 待备份排队；授权后补写并恢复 active
{
  const shared = { memory: new Map(), indexedDB: makeIDB() };
  shared.dir = makeDir('云盘/城市与地铁');
  const CM1 = makeEnv(shared);
  CM1.Save = fakeSave([{ slotId: 'g1.a1', gameId: 'g1', name: '测试进度', kind: 'auto', savedAt: 5000, text: '{"v":1}' }]);
  await CM1.Backup.init();
  assert.equal((await CM1.Backup.chooseFolder()).ok, true);
  assert.equal(CM1.Backup.status().status, 'active');

  // 模拟刷新：句柄保留在 IndexedDB，但浏览器要求重新授权
  shared.dir.perm = 'prompt';
  const CM2 = makeEnv(shared);
  CM2.Save = fakeSave([{ slotId: 'g1.a1', gameId: 'g1', name: '测试进度', kind: 'auto', savedAt: 5000, text: '{"v":1}' }]);
  await CM2.Backup.init();
  assert.equal(CM2.Backup.status().status, 'needs-permission');
  assert.equal(CM2.Backup.status().folderName, '云盘/城市与地铁');
  CM2.Backup.afterSave({ gameId: 'g1', name: '测试进度', kind: 'manual', savedAt: 8000, text: '{"v":2}' });
  assert.equal(CM2.Backup.status().pending, 1);
  const before = [...shared.dir.files.keys()].filter(f => f.endsWith('.cmsave.json')).length;
  const r = await CM2.Backup.reauthorize();
  assert.equal(r.ok, true);
  assert.equal(CM2.Backup.status().status, 'active');
  assert.equal(CM2.Backup.status().pending, 0);
  const after = [...shared.dir.files.keys()].filter(f => f.endsWith('.cmsave.json'));
  assert.ok(after.length >= before + 1, 'pending manual save is flushed after reauthorization');
  assert.ok(shared.dir.files.has('测试进度_' + stamp(8000) + '_手动.cmsave.json'));

  // 停止自动备份：清除句柄与配置，不再写入
  await CM2.Backup.disable();
  assert.equal(CM2.Backup.status().status, 'off');
  assert.equal(CM2.Backup.status().enabled, false);
  const count = [...shared.dir.files.keys()].filter(f => f.endsWith('.cmsave.json')).length;
  CM2.Backup.afterSave({ gameId: 'g1', name: '测试进度', kind: 'manual', savedAt: 9000, text: '{"v":3}' });
  await wait(80);
  assert.equal([...shared.dir.files.keys()].filter(f => f.endsWith('.cmsave.json')).length, count);
  console.log('PASS backup: permission restore, pending flush, disable');
}

// 4) 索引镜像：localStorage 索引丢失时，下次启动从 IndexedDB 镜像恢复
{
  const shared = { memory: new Map(), indexedDB: makeIDB() };
  const CM1 = makeEnv(shared);
  CM1.Save = fakeSave([]);
  await CM1.Backup.init();
  CM1.Backup.indexChanged(JSON.stringify({ games: { g1: { gameId: 'g1', name: '进度' } }, slots: { 'g1.a1': { slotId: 'g1.a1', key: 'cm1.slot.g1.a1.x', store: 'idb' } } }));
  await wait(150);
  shared.memory.delete('cm1.index'); // 模拟 localStorage 被清理
  const CM2 = makeEnv(shared);
  CM2.Save = fakeSave([]);
  await CM2.Backup.init();
  assert.equal(CM2.Backup.status().recoveredIndex, true);
  const idx = JSON.parse(shared.memory.get('cm1.index'));
  assert.ok(idx.slots['g1.a1']);
  // 索引损坏（存在但不是合法 JSON）时绝不覆盖
  shared.memory.set('cm1.index', '{broken');
  const CM3 = makeEnv(shared);
  CM3.Save = fakeSave([]);
  await CM3.Backup.init();
  assert.equal(CM3.Backup.status().recoveredIndex, false);
  assert.equal(shared.memory.get('cm1.index'), '{broken');
  console.log('PASS backup: index mirror recovery without overwriting corrupt index');
}

// 5) 文件夹写入失败（如磁盘满/权限被撤销）→ 记录错误，不抛出未处理异常；权限错误转为需重新授权
{
  const shared = { dir: makeDir('会失败的目录') };
  const CM = makeEnv(shared);
  CM.Save = fakeSave([{ slotId: 'g1.a1', gameId: 'g1', name: '测试', kind: 'auto', savedAt: 1000, text: '{"v":1}' }]);
  const B = CM.Backup;
  await B.init();
  await B.chooseFolder();
  const origCreate = shared.dir.getFileHandle.bind(shared.dir);
  shared.dir.getFileHandle = async function (file, opts) {
    if (file.endsWith('.cmsave.json')) throw fault('QuotaExceededError', '磁盘已满');
    return origCreate(file, opts);
  };
  B.afterSave({ gameId: 'g1', name: '测试', kind: 'auto', savedAt: 2000, text: '{"v":2}' });
  await until(() => /磁盘已满/.test(B.status().lastError), 'error recorded');
  assert.equal(B.status().status, 'active');
  shared.dir.getFileHandle = async function (file, opts) {
    if (file.endsWith('.cmsave.json')) throw fault('NotAllowedError', '权限被撤销');
    return origCreate(file, opts);
  };
  B.afterSave({ gameId: 'g1', name: '测试', kind: 'auto', savedAt: 3000, text: '{"v":3}' });
  await until(() => B.status().status === 'needs-permission', 'permission revoked');
  console.log('PASS backup: write failures are recorded, permission loss falls back to reauthorization');
}

console.log('ALL BACKUP TESTS PASSED');
