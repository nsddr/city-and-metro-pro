import fs from 'node:fs/promises';
import path from 'node:path';
import http from 'node:http';
import os from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// 真实浏览器基准（headless Edge / Chromium）：进图、跳 1 个月、跳 12 个月，并记录实际线程池大小。
// 用法：node scripts/bench-perf-browser.mjs [map=shsz]
const root = path.resolve(fileURLToPath(new URL('../', import.meta.url)));
const map = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'shsz';
const candidates = [process.env.CM_BROWSER, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/chromium', '/usr/bin/google-chrome'].filter(Boolean);
let browser;
for (const p of candidates) { try { await fs.access(p); browser = p; break; } catch {} }
if (!browser) throw Error('No Chromium browser found');
const task = await fs.mkdtemp(path.join(os.tmpdir(), 'city-metro-bench-')), profile = path.join(task, 'profile');
await fs.mkdir(profile);
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://localhost');
    const f = path.resolve(root, '.' + (u.pathname === '/' ? '/index.html' : decodeURIComponent(u.pathname)));
    if (!f.startsWith(root + path.sep)) throw Error('outside');
    const b = await fs.readFile(f);
    res.setHeader('Content-Type', mime[path.extname(f)] || 'application/octet-stream');
    res.end(b);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((r, j) => server.once('error', j).listen(0, '127.0.0.1', r));
const edge = spawn(browser, ['--headless=new', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-extensions', '--disable-sync', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0', '--user-data-dir=' + profile], { windowsHide: true, stdio: 'ignore' });
const delay = ms => new Promise(r => setTimeout(r, ms));
let ws, send;
try {
  let port;
  for (let i = 0; i < 100; i++) { try { port = Number((await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]); break; } catch {} await delay(100); }
  if (!port) throw Error('No debug port');
  const target = await (await fetch('http://127.0.0.1:' + port + '/json/new?' + encodeURIComponent('http://127.0.0.1:' + server.address().port + '/'), { method: 'PUT' })).json();
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let seq = 0; const waiting = new Map(), errors = [];
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id) { const w = waiting.get(m.id); if (w) { clearTimeout(w.timer); waiting.delete(m.id); m.error ? w.bad(Error(JSON.stringify(m.error))) : w.ok(m.result); } }
    else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map(a => a.description || a.value).join(' '));
  };
  send = (method, params = {}) => new Promise((ok, bad) => { const id = ++seq, timer = setTimeout(() => { waiting.delete(id); bad(Error('CDP timeout ' + method)); }, 180000); waiting.set(id, { ok, bad, timer }); ws.send(JSON.stringify({ id, method, params })); });
  const evaluate = async exp => {
    const r = await send('Runtime.evaluate', { expression: exp, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result?.value;
  };
  await send('Runtime.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 900, height: 600, deviceScaleFactor: 1, mobile: false });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  const until = async (exp, ms = 180000) => { const start = Date.now(); while (Date.now() - start < ms) { if (await evaluate(exp)) return; await delay(100); } throw Error('Wait ' + exp + '\n' + errors.join('\n')); };
  await until('!!window.CM?.ui&&!!document.querySelector(".start-menu")', 60000);
  await evaluate('CM.Settings.set("autosave",false);CM.Settings.set("sound",false);true');
  const result = await evaluate(`(async()=>{
    const delay=ms=>new Promise(r=>setTimeout(r,ms));
    let phases={};
    const wrap=(obj,name,label)=>{const orig=obj&&obj[name];if(typeof orig!=='function')return;obj[name]=function(...a){const t=performance.now();const r=orig.apply(this,a);if(r&&typeof r.next==='function')return (function*(){try{return yield* r}finally{phases[label]=(phases[label]||0)+performance.now()-t}})();phases[label]=(phases[label]||0)+performance.now()-t;return r;};};
    for(const [obj,name,label] of [[CM.City.prototype,'generateGen','cityGenerate'],[CM.Model.prototype,'buildZones','buildZones'],[CM.Model.prototype,'buildDemandGen','buildDemand'],[CM.Model.prototype,'computeAccessGen','computeAccess'],[CM.Model.prototype,'solveGen','solve'],[CM.Model.prototype,'solveNow','solveNow'],[CM.Model.prototype,'iterate','iterate'],[CM.Model.prototype,'refreshCityGen','refreshCity'],[CM.Game.prototype,'settleDay','settleDay'],[CM.Game.prototype,'monthGen','month'],[CM.Game.prototype,'rebuildSettlementTraffic','rebuild']]) wrap(obj,name,label);
    const t0=performance.now();
    CM.newGame({map:${JSON.stringify(map)},mode:'challenge',seed:20000101});
    while(CM.isLoading()||!CM.game) await delay(20);
    await delay(50);
    const createMs=performance.now()-t0;
    const createPhases={};for(const k of Object.keys(phases))createPhases[k]=Math.round(phases[k]*10)/10;
    CM.ui.closeScreen();CM.ui.closePanel(true);CM.game.setSpeed(0);
    const workers={};
    for(const k of ['CarPool','OdPool','SkimPool','DemandPool']) workers[k]=CM[k]?.list?.length??0;
    const jump={};
    const tw0=performance.now();
    while(CM.game.pending || CM.game.model.solving || CM.game.trafficPending || !CM.game.model.trafficReady()) { if(performance.now()-tw0>120000) throw new Error('trafficReady timeout'); await delay(20); }
    const trafficWaitMs=performance.now()-tw0;
    for(const m of [1,12]){
      phases={};
      const t=performance.now();
      if(!CM.game.startJump(m)) throw Error('startJump failed '+JSON.stringify({pending:!!CM.game.pending,jumping:!!CM.game.jumping,err:CM.game.settlementError||null,draft:!!CM.game.draft?.liveSnap,tp:CM.game.trafficPending,solving:CM.game.model.solving,ready:CM.game.model.trafficReady()}));
      while(CM.game.jumping) await delay(10);
      while(CM.game.pending) await delay(10);
      jump['m'+m]=performance.now()-t;
      const jp={};for(const k of Object.keys(phases))jp[k]=Math.round(phases[k]*10)/10;
      jump['p'+m]=jp;
    }
    return {map:${JSON.stringify(map)},cores:navigator.hardwareConcurrency,memory:navigator.deviceMemory??null,createMs,createPhases,trafficWaitMs,jump,workers};
  })()`);
  for (const k of ['createMs']) result[k] = Math.round(result[k]);
  for (const k of Object.keys(result.jump)) if (typeof result.jump[k] === 'number') result.jump[k] = Math.round(result.jump[k]);
  result.errors = errors;
  console.log(JSON.stringify(result, null, 2));
} finally {
  if (send) await Promise.race([send('Browser.close').catch(() => {}), delay(1500)]);
  if (ws) ws.close();
  edge.kill(); if (process.platform === 'win32' && edge.pid) spawnSync('taskkill', ['/PID', String(edge.pid), '/T', '/F'], { stdio: 'ignore' });
  server.closeAllConnections(); await new Promise(r => server.close(r));
  await fs.rm(task, { recursive: true, force: true, maxRetries: 6, retryDelay: 100 });
}