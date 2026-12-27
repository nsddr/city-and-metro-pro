#!/usr/bin/env node
// 城市与地铁 · 本地静态服务器（零依赖，Node.js 18+）
// 用法：node serve.mjs [--port 8080] [--host 127.0.0.1] [--no-open] [--quiet] [--backup-dir <目录>]
import { createServer } from 'node:http';
import { createReadStream, existsSync } from 'node:fs';
import { mkdir, readFile, readdir, rename, stat, unlink, writeFile, copyFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const hasFlag = (name) => args.includes(name);
const optValue = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : fallback;
};

const HOST = optValue('--host', process.env.HOST || '127.0.0.1');
const START_PORT = Number(optValue('--port', process.env.PORT || 8080));
const OPEN_BROWSER = !hasFlag('--no-open') && process.env.NO_OPEN !== '1';
const QUIET = hasFlag('--quiet');

// ---------------- 本机存档备份（AppData\Local\city-and-metro） ----------------
function defaultBackupDir() {
  if (process.platform === 'win32') {
    const base = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    return path.join(base, 'city-and-metro');
  }
  if (process.platform === 'darwin') return path.join(os.homedir(), 'Library', 'Application Support', 'city-and-metro');
  return path.join(process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share'), 'city-and-metro');
}
const CUSTOM_BACKUP_DIR = !!(optValue('--backup-dir', null) || process.env.CM_BACKUP_DIR);
const BACKUP_DIR = path.resolve(optValue('--backup-dir', process.env.CM_BACKUP_DIR || defaultBackupDir()));
// 旧版默认备份目录在 AppData\Roaming：新版启动时把其中 Local 还没有的备份文件复制过来（不覆盖 Local 已有文件，也不删除旧文件）；
// 漏进清单的文件会在列出备份时由 reconcileBackupManifest 补上
async function migrateLegacyBackup() {
  if (CUSTOM_BACKUP_DIR || process.platform !== 'win32') return;
  const legacy = path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'city-and-metro');
  if (path.resolve(legacy) === BACKUP_DIR || !existsSync(legacy)) return;
  try {
    await mkdir(BACKUP_DIR, { recursive: true });
    const existing = new Set(await readdir(BACKUP_DIR));
    for (const f of await readdir(legacy)) {
      if (existing.has(f)) continue;
      const from = path.join(legacy, f), to = path.join(BACKUP_DIR, f);
      if ((await stat(from)).isFile()) await copyFile(from, to);
    }
  } catch { /* 迁移失败不影响使用，旧目录里的存档文件仍可手动导入 */ }
}
await migrateLegacyBackup();
const BACKUP_MANIFEST = 'city-metro-backups.json';
const KEEP_AUTO = 10;                 // 自动备份每个进度保留最近 N 份；手动/导入备份永久保留
const MAX_BACKUP_BODY = 64 * 1024 * 1024;

function safeFileName(s) {
  return String(s || '存档').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/[. ]+$/g, '').trim().slice(0, 40) || '存档';
}
function pad2(n) { return n < 10 ? '0' + n : '' + n; }
function backupStamp(ms) {
  const d = new Date(ms || Date.now());
  return d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '-' + pad2(d.getHours()) + pad2(d.getMinutes()) + pad2(d.getSeconds());
}
function backupKindLabel(kind) { return kind === 'auto' ? '自动' : kind === 'import' ? '导入' : kind === 'backup' ? '升级前备份' : '手动'; }
function backupError(message, statusCode) { return Object.assign(new Error(message), { statusCode }); }

async function readBackupManifest() {
  try {
    const o = JSON.parse(await readFile(path.join(BACKUP_DIR, BACKUP_MANIFEST), 'utf8'));
    if (o && typeof o === 'object' && Array.isArray(o.entries)) return o;
  } catch { /* 首次保存或清单不存在 */ }
  return { app: 'city-metro', version: 1, entries: [] };
}
async function writeBackupManifest(manifest) {
  const target = path.join(BACKUP_DIR, BACKUP_MANIFEST);
  const tmp = target + '.' + process.pid + '.tmp';
  const text = JSON.stringify(manifest, null, 2);
  try { await writeFile(tmp, text, 'utf8'); await rename(tmp, target); }
  catch { await writeFile(target, text, 'utf8'); }
}
// 备份目录里手动放入、或旧版本/迁移留下的 .cmsave.json 可能没有清单记录：列出时扫描目录，把漏掉的文件补进清单；
// 清单里文件已不存在的条目不再列出（不删除目录里的任何文件）
async function reconcileBackupManifest() {
  return withBackupLock(async () => {
    const manifest = await readBackupManifest();
    if (!existsSync(BACKUP_DIR)) return manifest;
    let files; try { files = await readdir(BACKUP_DIR); } catch { return manifest; }
    const known = new Set(manifest.entries.map((e) => e.file));
    let changed = false;
    for (const f of files) {
      if (!f.endsWith('.cmsave.json') || known.has(f)) continue;
      const full = path.join(BACKUP_DIR, f);
      let st; try { st = await stat(full); if (!st.isFile()) continue; } catch { continue; }
      let name = f.replace(/\.cmsave\.json$/, ''), gameId = 'imported:' + f, map = '', savedAt = Math.round(st.mtimeMs || Date.now());
      let kind = 'manual';
      const m = /_(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})_([^_]+?)(?:_\d+)?\.cmsave\.json$/.exec(f);
      if (m) { const k = m[7]; kind = k === '自动' ? 'auto' : k === '导入' ? 'import' : k === '升级前' ? 'backup' : 'manual'; name = f.slice(0, m.index) || name; }
      try {
        const env = JSON.parse(await readFile(full, 'utf8'));
        if (env && Number.isFinite(env.savedAt)) savedAt = env.savedAt;
        const body = env && typeof env.body === 'string' ? JSON.parse(env.body) : null;
        const meta = (body && body.meta) || {};
        if (meta.name) name = meta.name;
        if (meta.gameId) gameId = meta.gameId;
        map = meta.map || '';
      } catch { /* 损坏或非标准文件仍按文件名列出，恢复时由导入校验给出提示 */ }
      manifest.entries.push({ gameId, name: name || '存档', file: f, savedAt, size: st.size, kind, map, recovered: true });
      changed = true;
    }
    const before = manifest.entries.length;
    manifest.entries = manifest.entries.filter((e) => typeof e.file === 'string' && e.file === path.basename(e.file) && existsSync(path.join(BACKUP_DIR, e.file)));
    if (manifest.entries.length !== before) changed = true;
    if (changed) { manifest.updatedAt = Date.now(); await writeBackupManifest(manifest); }
    return manifest;
  });
}
let backupTail = Promise.resolve();
function withBackupLock(work) {
  const next = backupTail.then(work, work);
  backupTail = next.then(() => {}, () => {});
  return next;
}
function readRequestBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0, done = false;
    const fail = (err) => { if (done) return; done = true; reject(err); };
    req.on('data', (chunk) => {
      if (done) return;
      size += chunk.length;
      if (size > limit) { fail(backupError('存档文件过大', 413)); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on('end', () => { if (done) return; done = true; resolve(Buffer.concat(chunks).toString('utf8')); });
    req.on('error', fail);
    req.on('aborted', () => fail(backupError('请求被中断', 400)));
  });
}

async function backupSave(body) {
  if (!body || typeof body.text !== 'string' || !body.text) throw backupError('缺少存档内容', 400);
  if (body.text.length > MAX_BACKUP_BODY) throw backupError('存档文件过大', 413);
  return withBackupLock(async () => {
    await mkdir(BACKUP_DIR, { recursive: true });   // 首次保存时才创建目录
    const manifest = await readBackupManifest();
    const gameId = String(body.gameId || '');
    const name = String(body.name || '存档');
    const kind = ['auto', 'manual', 'import'].includes(body.kind) ? body.kind : 'manual';
    const savedAt = Number.isFinite(body.savedAt) ? body.savedAt : Date.now();
    const base = safeFileName(name) + '_' + backupStamp(savedAt) + '_' + backupKindLabel(kind);
    const used = new Set(manifest.entries.map((e) => e.file));
    let file = base + '.cmsave.json';
    if (used.has(file)) {
      let n = 2;
      while (used.has(base + '_' + n + '.cmsave.json')) n++;
      file = base + '_' + n + '.cmsave.json';
    }
    await writeFile(path.join(BACKUP_DIR, file), body.text, 'utf8');
    manifest.entries.push({ gameId, name, file, savedAt, size: body.text.length, kind });
    // 只清理该进度超出保留份数的「自动备份」；手动/导入/升级前备份永久保留
    const autos = manifest.entries.filter((e) => e.gameId === gameId && e.kind === 'auto').sort((a, b) => b.savedAt - a.savedAt);
    const drop = autos.slice(KEEP_AUTO);
    for (const e of drop) {
      try { await unlink(path.join(BACKUP_DIR, path.basename(e.file))); } catch { /* 文件可能已被手动删除 */ }
    }
    if (drop.length) manifest.entries = manifest.entries.filter((e) => !drop.includes(e));
    manifest.updatedAt = Date.now();
    await writeBackupManifest(manifest);
    return { ok: true, file, dir: BACKUP_DIR, savedAt, count: manifest.entries.length };
  });
}

async function handleBackupApi(req, res, method, url) {
  const sendJson = (code, obj) => {
    const buf = Buffer.from(JSON.stringify(obj), 'utf8');
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': buf.length, 'Cache-Control': 'no-store' });
    res.end(buf);
  };
  try {
    if (url.pathname === '/__backup/info' && method === 'GET') {
      const manifest = await reconcileBackupManifest();
      const entries = manifest.entries.slice().sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
      sendJson(200, { ok: true, dir: BACKUP_DIR, exists: existsSync(BACKUP_DIR), count: entries.length, entries });
      return;
    }
    if (url.pathname === '/__backup/save' && method === 'POST') {
      const raw = await readRequestBody(req, MAX_BACKUP_BODY + 1024 * 1024);
      let body;
      try { body = JSON.parse(raw); } catch { throw backupError('请求内容不是有效的 JSON', 400); }
      const result = await backupSave(body);
      sendJson(200, result);
      return;
    }
    if (url.pathname === '/__backup/file' && method === 'GET') {
      const name = url.searchParams.get('name') || '';
      if (!name || name !== path.basename(name) || !name.endsWith('.cmsave.json')) throw backupError('备份文件名无效', 400);
      const manifest = await reconcileBackupManifest();
      if (!manifest.entries.some((e) => e.file === name)) throw backupError('备份不存在', 404);
      let text;
      try { text = await readFile(path.join(BACKUP_DIR, name), 'utf8'); }
      catch { throw backupError('备份文件不存在或无法读取', 404); }
      const buf = Buffer.from(text, 'utf8');
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': buf.length, 'Cache-Control': 'no-store' });
      res.end(buf);
      return;
    }
    throw backupError('未知的备份接口', 404);
  } catch (err) {
    sendJson(err && err.statusCode || 500, { ok: false, error: (err && err.message) || '备份服务错误' });
  }
}

if (!Number.isInteger(START_PORT) || START_PORT < 1 || START_PORT > 65535) {
  console.error(`[启动失败] 端口无效：${optValue('--port', process.env.PORT || 8080)}（应为 1-65535 的整数）`);
  process.exit(1);
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jsonc': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
  '.bin': 'application/octet-stream',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
};

function resolvePath(urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  if (decoded.includes('\0')) return null;
  const abs = path.resolve(ROOT, '.' + path.sep + decoded.replace(/^\/+/, ''));
  if (abs !== ROOT && !abs.startsWith(ROOT + path.sep)) return null;
  return abs;
}

function parseRange(header, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(header).trim());
  if (!m) return null;
  let start;
  let end;
  if (m[1] === '' && m[2] === '') return null;
  if (m[1] === '') {
    // 后缀范围：最后 N 字节
    const suffix = Number(m[2]);
    if (!suffix) return null;
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(m[1]);
    end = m[2] === '' ? size - 1 : Number(m[2]);
  }
  if (start > end || start >= size) return null;
  return { start, end: Math.min(end, size - 1) };
}

function sendText(res, status, body, extraHeaders = {}) {
  const buf = Buffer.from(body, 'utf8');
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': buf.length,
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(buf);
}

const server = createServer(async (req, res) => {
  const started = Date.now();
  const method = req.method || 'GET';
  let status = 500;

  res.on('finish', () => {
    if (QUIET) return;
    const ms = Date.now() - started;
    console.log(`  ${method.padEnd(4)} ${String(status).padEnd(3)} ${req.url}  (${ms}ms)`);
  });

  try {
    if (req.url && req.url.startsWith('/__backup/')) {
      let apiUrl;
      try { apiUrl = new URL(req.url, 'http://localhost'); } catch { status = 400; sendText(res, status, '400 Bad Request'); return; }
      status = 200;
      await handleBackupApi(req, res, method, apiUrl);
      return;
    }
    if (method !== 'GET' && method !== 'HEAD') {
      status = 405;
      sendText(res, status, '405 Method Not Allowed', { Allow: 'GET, HEAD' });
      return;
    }

    let pathname;
    try {
      pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    } catch {
      status = 400;
      sendText(res, status, '400 Bad Request');
      return;
    }

    let abs = resolvePath(pathname);
    if (!abs) {
      status = 403;
      sendText(res, status, '403 Forbidden');
      return;
    }

    let info;
    try {
      info = await stat(abs);
    } catch {
      status = 404;
      sendText(res, status, `404 Not Found\n${pathname}`);
      return;
    }

    if (info.isDirectory()) {
      if (!pathname.endsWith('/')) {
        status = 301;
        res.writeHead(status, { Location: pathname + '/' + (new URL(req.url, 'http://localhost').search || '') });
        res.end();
        return;
      }
      abs = path.join(abs, 'index.html');
      try {
        info = await stat(abs);
      } catch {
        status = 404;
        sendText(res, status, `404 Not Found\n${pathname}（目录下没有 index.html）`);
        return;
      }
    }

    if (!info.isFile()) {
      status = 404;
      sendText(res, status, '404 Not Found');
      return;
    }

    const size = info.size;
    const ext = path.extname(abs).toLowerCase();
    const headers = {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Last-Modified': info.mtime.toUTCString(),
      'Cache-Control': 'no-cache',
      'Accept-Ranges': 'bytes',
      'X-Content-Type-Options': 'nosniff',
    };

    let start = 0;
    let end = size - 1;
    const rangeHeader = req.headers.range;
    if (rangeHeader) {
      const range = parseRange(rangeHeader, size);
      if (!range) {
        status = 416;
        res.writeHead(status, { ...headers, 'Content-Range': `bytes */${size}`, 'Content-Length': 0 });
        res.end();
        return;
      }
      start = range.start;
      end = range.end;
      status = 206;
      headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
    } else {
      status = 200;
    }

    headers['Content-Length'] = size === 0 ? 0 : end - start + 1;

    if (method === 'HEAD' || size === 0) {
      res.writeHead(status, headers);
      res.end();
      return;
    }

    res.writeHead(status, headers);
    const stream = createReadStream(abs, { start, end });
    stream.on('error', () => {
      res.destroy();
    });
    res.on('close', () => stream.destroy());
    stream.pipe(res);
  } catch (err) {
    console.error('[服务器错误]', err);
    if (!res.headersSent) {
      status = 500;
      sendText(res, status, '500 Internal Server Error');
    } else {
      res.destroy();
    }
  }
});

server.on('clientError', (err, socket) => {
  if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
});

function openBrowser(url) {
  try {
    if (process.platform === 'win32') {
      spawn('cmd', ['/c', 'start', '', url], { stdio: 'ignore', detached: true, windowsHide: true }).unref();
    } else if (process.platform === 'darwin') {
      spawn('open', [url], { stdio: 'ignore', detached: true }).unref();
    } else {
      spawn('xdg-open', [url], { stdio: 'ignore', detached: true }).unref();
    }
  } catch {
    // 打不开浏览器不影响服务，用户手动访问即可
  }
}

const MAX_TRIES = 20;
let port = START_PORT;

function onListening() {
  const displayHost = HOST === '0.0.0.0' || HOST === '::' ? 'localhost' : HOST;
  const url = `http://${displayHost}:${port}/`;
  console.log('');
  console.log('  ┌──────────────────────────────────────────────────┐');
  console.log('  │   城市与地铁 · 本地服务器                          │');
  console.log('  └──────────────────────────────────────────────────┘');
  console.log(`  目录：${ROOT}`);
  console.log(`  地址：${url}`);
  console.log(`  存档自动备份：${BACKUP_DIR}（首次保存时自动创建）`);
  if (HOST === '0.0.0.0' || HOST === '::') {
    console.log('  已监听全部网卡，局域网内其他设备也可通过本机 IP 访问。');
  }
  console.log('  按 Ctrl+C 停止服务。');
  console.log('');
  if (OPEN_BROWSER) openBrowser(url);
}

// 只注册一次，避免端口冲突重试时横幅/打开浏览器被重复触发
server.on('listening', onListening);

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE' && port < START_PORT + MAX_TRIES && port < 65535) {
    console.log(`  端口 ${port} 已被占用，尝试 ${port + 1} ...`);
    port += 1;
    server.listen(port, HOST);
    return;
  }
  if (err.code === 'EADDRINUSE') {
    console.error(`[启动失败] 端口 ${START_PORT}~${port} 均被占用，请用 --port 指定其他端口。`);
  } else if (err.code === 'EACCES') {
    console.error(`[启动失败] 没有权限监听端口 ${port}，请换一个更大的端口（如 --port 8080）。`);
  } else {
    console.error('[启动失败]', err.message || err);
  }
  process.exit(1);
});

server.listen(port, HOST);

function shutdown() {
  console.log('\n  正在停止服务器 ...');
  server.close(() => process.exit(0));
  // 兜底：有长连接未断开时 1 秒后强制退出
  setTimeout(() => process.exit(0), 1000).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
