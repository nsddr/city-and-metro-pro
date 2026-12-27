// 本地启动器（serve.mjs）存档备份接口测试：使用临时目录，不触碰真实 AppData。
import { spawn } from 'node:child_process';
import { readFile, rm, stat, writeFile, unlink } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const servePath = fileURLToPath(new URL('../serve.mjs', import.meta.url));
const backupDir = path.join(os.tmpdir(), 'city-metro-backup-test-' + process.pid + '-' + Date.now());
const port = 20000 + Math.floor(Math.random() * 20000);
const base = 'http://127.0.0.1:' + port;
const child = spawn(process.execPath, [servePath, '--no-open', '--port', String(port), '--backup-dir', backupDir, '--quiet'], { stdio: ['ignore', 'pipe', 'pipe'] });
let logs = '';
child.stdout.on('data', d => { logs += d; });
child.stderr.on('data', d => { logs += d; });

const wait = ms => new Promise(r => setTimeout(r, ms));
async function until(fn, label, ms = 8000) {
  const end = Date.now() + ms;
  let last;
  while (Date.now() < end) {
    try { const v = await fn(); if (v) return v; } catch (e) { last = e; }
    await wait(60);
  }
  throw new Error('timeout: ' + label + (last ? ' (' + last.message + ')' : ''));
}
const post = (body, raw) => fetch(base + '/__backup/save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: raw ? body : JSON.stringify(body) });
const info = async () => (await fetch(base + '/__backup/info')).json();
const save = (body) => post(body).then(r => r.json().then(o => ({ status: r.status, ...o })));

try {
  // 1) 服务就绪：备份目录此时尚未创建
  const first = await until(async () => { const r = await fetch(base + '/__backup/info'); return r.ok ? r.json() : null; }, 'server ready');
  assert.equal(first.ok, true);
  assert.equal(first.dir, path.resolve(backupDir));
  assert.equal(first.exists, false, 'backup dir is created lazily on first save');
  assert.equal(first.entries.length, 0);
  await assert.rejects(stat(backupDir), /ENOENT/);

  // 2) 首次保存：自动创建目录并写入存档文件与清单
  const text = JSON.stringify({ format: 'city-metro-save', body: '{"v":1}' });
  const r1 = await save({ gameId: 'g1', name: '测试进度', kind: 'manual', savedAt: 1766000000000, text });
  assert.equal(r1.ok, true, r1.error);
  assert.equal(r1.file, '测试进度_' + stamp(1766000000000) + '_手动.cmsave.json');
  assert.equal((await stat(backupDir)).isDirectory(), true);
  assert.equal(await readFile(path.join(backupDir, r1.file), 'utf8'), text);
  const m1 = JSON.parse(await readFile(path.join(backupDir, 'city-metro-backups.json'), 'utf8'));
  assert.equal(m1.entries.length, 1);
  assert.equal(m1.entries[0].kind, 'manual');
  assert.equal(m1.entries[0].size, text.length);

  // 3) 自动备份连续写入 12 次：只保留最近 10 份自动备份；手动备份不受影响
  for (let i = 0; i < 12; i++) {
    const r = await save({ gameId: 'g1', name: '测试进度', kind: 'auto', savedAt: 1766000001000 + i * 1000, text: '{"auto":' + i + '}' });
    assert.equal(r.ok, true, r.error);
  }
  const m2 = JSON.parse(await readFile(path.join(backupDir, 'city-metro-backups.json'), 'utf8'));
  const autos = m2.entries.filter(e => e.gameId === 'g1' && e.kind === 'auto').sort((a, b) => a.savedAt - b.savedAt);
  assert.equal(autos.length, 10, 'auto backups are capped at 10 per game');
  assert.equal(autos[0].savedAt, 1766000003000, 'oldest auto backups are pruned');
  assert.equal(m2.entries.filter(e => e.kind === 'manual').length, 1, 'manual backups are never pruned');
  assert.ok((await stat(path.join(backupDir, r1.file))).isFile(), 'manual backup file still on disk');

  // 4) 导入备份永久保留；同名同秒文件自动加后缀
  const r3 = await save({ gameId: 'g1', name: '测试进度', kind: 'import', savedAt: 1766000000000, text: '{"imported":true}' });
  assert.equal(r3.ok, true);
  const r4 = await save({ gameId: 'g2', name: 'a/b:c', kind: 'manual', savedAt: 1766000000000, text: '{"x":1}' });
  assert.equal(r4.ok, true);
  assert.match(r4.file, /^a_b_c_/);
  const r5 = await save({ gameId: 'g2', name: 'a/b:c', kind: 'manual', savedAt: 1766000000000, text: '{"x":2}' });
  assert.match(r5.file, /_2\.cmsave\.json$/);

  // 5) 列表、读取原文、非法请求
  const inf = await info();
  assert.equal(inf.exists, true);
  assert.equal(inf.entries.length, 14);
  assert.ok(inf.entries[0].savedAt >= inf.entries[1].savedAt, 'entries sorted newest first');
  const fileRes = await fetch(base + '/__backup/file?name=' + encodeURIComponent(r1.file));
  assert.equal(fileRes.status, 200);
  assert.equal(await fileRes.text(), text);
  const diskFiles = (await import('node:fs/promises')).readdir;
  assert.equal((await diskFiles(backupDir)).filter(f => f.endsWith('.cmsave.json')).length, inf.entries.length);

  const trav = await fetch(base + '/__backup/file?name=' + encodeURIComponent('../city-metro-backups.json'));
  assert.equal(trav.status, 400, 'path traversal is rejected');
  const unknown = await fetch(base + '/__backup/file?name=unknown.cmsave.json');
  assert.equal(unknown.status, 404);
  assert.equal((await post('{broken', true)).status, 400, 'invalid JSON is rejected');
  const noText = await post({ gameId: 'g1', name: 'x', kind: 'manual' });
  assert.equal(noText.status, 400, 'missing save text is rejected');

  // 6) 手动放进目录的存档（清单里没有记录）也能在备份列表中看到并恢复；清单里已删除的文件不再列出
  const orphan = '手动放入_20260101-120000_手动.cmsave.json';
  const orphanText = JSON.stringify({ format: 'city-metro-save', version: 2, savedAt: 1767000000000, body: JSON.stringify({ meta: { gameId: 'g9', name: '手动放入的进度', map: 'sh' }, clock: { y: 2001, m: 5, d: 1 } }) });
  await writeFile(path.join(backupDir, orphan), orphanText, 'utf8');
  const inf2 = await info();
  const found = inf2.entries.find(e => e.file === orphan);
  assert.ok(found, 'orphan backup file in directory is listed');
  assert.equal(found.name, '手动放入的进度');
  assert.equal(found.gameId, 'g9');
  assert.equal(found.recovered, true);
  assert.equal(found.savedAt, 1767000000000);
  const orphanRes = await fetch(base + '/__backup/file?name=' + encodeURIComponent(orphan));
  assert.equal(orphanRes.status, 200);
  assert.equal(await orphanRes.text(), orphanText);
  const m3 = JSON.parse(await readFile(path.join(backupDir, 'city-metro-backups.json'), 'utf8'));
  assert.ok(m3.entries.some(e => e.file === orphan), 'manifest is reconciled with the directory');
  await unlink(path.join(backupDir, orphan));
  const inf3 = await info();
  assert.ok(!inf3.entries.some(e => e.file === orphan), 'entry whose file was deleted is no longer listed');

  console.log('PASS server backup: lazy AppData dir creation, manual kept forever, auto capped at 10, restore read, validation, orphan files reconciled');
} catch (e) {
  console.error('server logs:\n' + logs);
  throw e;
} finally {
  child.kill();
  await wait(200);
  await rm(backupDir, { recursive: true, force: true }).catch(() => {});
}

function pad2(n) { return n < 10 ? '0' + n : '' + n; }
function stamp(ms) {
  const d = new Date(ms);
  return d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '-' + pad2(d.getHours()) + pad2(d.getMinutes()) + pad2(d.getSeconds());
}
