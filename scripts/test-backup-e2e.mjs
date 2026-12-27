// 端到端：js/backup.js（server 模式）↔ serve.mjs 本机备份接口，使用临时目录。
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const source = await readFile(new URL('../js/backup.js', import.meta.url), 'utf8');
const servePath = fileURLToPath(new URL('../serve.mjs', import.meta.url));
const backupDir = path.join(os.tmpdir(), 'city-metro-e2e-' + process.pid + '-' + Date.now());
const port = 20000 + Math.floor(Math.random() * 20000);
const base = 'http://127.0.0.1:' + port;
const child = spawn(process.execPath, [servePath, '--no-open', '--port', String(port), '--backup-dir', backupDir, '--quiet'], { stdio: ['ignore', 'pipe', 'pipe'] });
const wait = ms => new Promise(r => setTimeout(r, ms));
async function until(fn, label, ms = 8000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { try { const v = await fn(); if (v) return v; } catch { /* retry */ } await wait(50); }
  throw new Error('timeout: ' + label);
}

function makeClient(slots) {
  const memory = new Map();
  const ctx = {
    CM: { CFG: { saves: { prefix: 'cm1.' } } }, console, document: {},
    localStorage: { getItem: k => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, String(v)), removeItem: k => memory.delete(k) },
    indexedDB: { open() { const req = {}; queueMicrotask(() => { const m = new Map(); const db = { objectStoreNames: { contains: () => true }, createObjectStore() {}, transaction() { const tx = {}; tx.objectStore = () => ({ get: k => { const r = {}; queueMicrotask(() => { r.result = m.get(k); r.onsuccess?.(); tx.oncomplete?.(); }); return r; }, put: (v, k) => { const r = {}; queueMicrotask(() => { m.set(k, v); r.onsuccess?.(); tx.oncomplete?.(); }); return r; }, delete: k => { const r = {}; queueMicrotask(() => { m.delete(k); r.onsuccess?.(); tx.oncomplete?.(); }); return r; } }); return tx; }, close() {} }; req.result = db; req.onsuccess?.(); }); return req; } },
    navigator: { storage: { persisted: async () => true } },
    fetch: (url, opts) => fetch(new URL(url, base).href, opts),
    AbortController, URL, setTimeout, clearTimeout, setInterval, clearInterval, Promise, Date, JSON, Math, Set, Map, Error, Object, Array, String, Number, Boolean,
  };
  ctx.window = ctx;   // 无 showDirectoryPicker → 只能走 server 模式
  ctx.CM.Save = {
    list() {
      const games = new Map();
      for (const s of slots) { let g = games.get(s.gameId); if (!g) games.set(s.gameId, g = { gameId: s.gameId, slots: [] }); g.slots.push(s); }
      return [...games.values()].map(g => ({ ...g, slots: g.slots.slice().sort((a, b) => b.savedAt - a.savedAt) }));
    },
    async slotText(id) { const s = slots.find(x => x.slotId === id); return { meta: { name: s.name }, text: s.text }; },
  };
  vm.createContext(ctx);
  vm.runInContext(source, ctx, { filename: 'backup.js' });
  return ctx.CM.Backup;
}

let B = null;
try {
  await until(async () => (await fetch(base + '/__backup/info')).ok, 'server ready');
  const slots = [
    { slotId: 'g1.a1', gameId: 'g1', name: '广州进度', kind: 'auto', savedAt: 1000, text: '{"slot":"a1"}' },
    { slotId: 'g1.m1', gameId: 'g1', name: '广州进度', kind: 'manual', savedAt: 2000, text: '{"slot":"m1"}' },
  ];
  B = makeClient(slots);
  await B.init();
  const s0 = B.status();
  assert.equal(s0.serverAvailable, true);
  assert.equal(s0.mode, 'server');
  assert.equal(s0.status, 'active');
  assert.equal(s0.dirLabel, path.resolve(backupDir));
  await assert.rejects((await import('node:fs/promises')).stat(backupDir), /ENOENT/, 'dir not created before first save');

  // 一次新的手动保存：afterSave 自动写入 AppData 备份目录并创建目录
  B.afterSave({ gameId: 'g1', name: '广州进度', kind: 'manual', savedAt: 3000, text: '{"slot":"new-manual"}' });
  await until(async () => (await (await fetch(base + '/__backup/info')).json()).entries.length === 1, 'afterSave writes backup');
  assert.equal((await (await import('node:fs/promises')).stat(backupDir)).isDirectory(), true);
  assert.equal(await readFile(path.join(backupDir, B.status().lastFile), 'utf8'), '{"slot":"new-manual"}');

  // 立即备份全部：把浏览器中现有 2 个存档也写进去（共 3 份）
  const r = await B.backupAll();
  assert.equal(r.ok, true);
  assert.equal(r.count, 2);
  const lb = await B.listBackups();
  assert.equal(lb.ok, true);
  assert.equal(lb.entries.length, 3);
  assert.equal(lb.entries[0].savedAt, 3000);

  // 从备份恢复：读取原文交给 Save.importText
  const target = lb.entries.find(e => e.slotId === undefined && e.kind === 'manual' && e.savedAt === 2000);
  const rr = await B.restoreEntry(target);
  assert.equal(rr.ok, true);
  assert.equal(rr.text, '{"slot":"m1"}');
  assert.equal((await B.restoreEntry({ file: '../city-metro-backups.json' })).ok, false);

  // 停止 / 重新启用
  await B.disable();
  assert.equal(B.status().status, 'off');
  B.afterSave({ gameId: 'g1', name: '广州进度', kind: 'auto', savedAt: 4000, text: '{"slot":"ignored"}' });
  await wait(120);
  assert.equal((await B.listBackups()).entries.length, 3, 'disabled backup does not write');
  const en = await B.enableServer();
  assert.equal(en.ok, true);
  assert.equal(B.status().status, 'active');

  console.log('PASS e2e backup: server mode auto-backup, backup all, list/restore, disable/enable');

  // 服务中断：给出明确提示并把存档排队；服务恢复后自动补写（不再只报 Failed to fetch）
  child.kill();
  await wait(400);
  B.afterSave({ gameId: 'g1', name: '广州进度', kind: 'auto', savedAt: 5000, text: '{"slot":"while-down"}' });
  await until(async () => B.status().serverDown === true, 'server down detected');
  assert.match(B.status().lastError, /本机备份服务已停止/);
  assert.equal(B.status().pendingServer, 1);
  const again = await B.backupAll();
  assert.equal(again.ok, false);
  assert.match(again.error, /本机备份服务已停止/);
  const child2 = spawn(process.execPath, [servePath, '--no-open', '--port', String(port), '--backup-dir', backupDir, '--quiet'], { stdio: 'ignore' });
  try {
    await until(async () => (await fetch(base + '/__backup/info')).ok, 'server back');
    await until(async () => B.status().serverDown === false && B.status().pendingServer === 0, 'pending flushed after recovery', 45000);
    const lb2 = await B.listBackups();
    assert.equal(lb2.entries.some(e => e.savedAt === 5000), true, '断线期间的存档已补写');
    assert.equal(B.status().lastError, '');
    console.log('PASS e2e backup: server down message, pending queue, auto flush after recovery');
  } finally { child2.kill(); }
} finally {
  try { child.kill(); } catch { /* 已结束 */ }
  try { await B.disable(); } catch { /* 清理探测定时器 */ }
  await wait(200);
  await (await import('node:fs/promises')).rm(backupDir, { recursive: true, force: true }).catch(() => {});
}
