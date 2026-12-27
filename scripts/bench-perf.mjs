import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

// 可在 Node 里重复运行的性能基准：不启动浏览器、不读玩家存档，只测纯逻辑。
// 用法：node scripts/bench-perf.mjs [map ...]（默认 shsz sh bj）
const root = fileURLToPath(new URL('../', import.meta.url));
const args = process.argv.slice(2);
const maps = args.filter(a => !a.startsWith('--'));
const mapList = maps.length ? maps : ['shsz', 'sh', 'bj'];
const cores = Number((args.find(a => a.startsWith('--cores=')) || '').split('=')[1]) || 16;
const mem = Number((args.find(a => a.startsWith('--memory=')) || '').split('=')[1]) || 16;
const warm = process.argv.includes('--warm');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const memory = new Map();
const env = vm.createContext({
  console, MessageChannel, performance, crypto: globalThis.crypto, atob, btoa, TextEncoder, TextDecoder,
  setTimeout, clearTimeout, setInterval: () => 0,
  navigator: { hardwareConcurrency: cores, deviceMemory: mem },
  matchMedia: () => ({ matches: false }),
  localStorage: { getItem: k => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, String(v)), removeItem: k => memory.delete(k) },
});
env.window = env;
const load = (file, timeout = 30000) => vm.runInContext(read(file), env, { filename: file, timeout });
const scripts = [...read('index.html').matchAll(/<script src="([^"?]+)(?:\?[^"]*)?"([^>]*)>/g)];
for (const [, file, attrs] of scripts) {
  if (attrs.includes('application/city-metro-geo')) continue;
  load(file);
  if (file === 'js/save.js') break;
}
const C = env.CM;
C.UI = function () {};
for (const f of ['settings', 'corp', 'fleet', 'takeover']) load('js/' + f + '.js');
C.UI.fareText = () => '';

const stats = {};
const reset = () => { for (const k of Object.keys(stats)) delete stats[k]; };
const add = (k, ms) => { stats[k] = (stats[k] || 0) + ms; };
// 记录同步函数和生成器函数的完整执行时间（生成器跨 yield 的耗时也算在内）。
const timed = (obj, name, label = name) => {
  const orig = obj[name];
  obj[name] = function (...a) {
    const t0 = performance.now();
    const r = orig.apply(this, a);
    if (r && typeof r.next === 'function') {
      return (function* () {
        try { return yield* r; }
        finally { add(label, performance.now() - t0); }
      })();
    }
    add(label, performance.now() - t0);
    return r;
  };
};
timed(C.City.prototype, 'generateGen', 'city.generate');
timed(C.Metro, 'compile', 'metro.compile');
const origBuildZones = C.Model.prototype.buildZones;
C.Model.prototype.buildZones = function (...a) { const t0 = performance.now(); const r = origBuildZones.apply(this, a); add('model.buildZones', performance.now() - t0); return r; };
timed(C.Model.prototype, 'buildDemandGen', 'model.buildDemand');
timed(C.Model.prototype, 'computeAccessGen', 'model.computeAccess');
timed(C.Model.prototype, 'refreshCityGen', 'model.refreshCity');
timed(C.Model.prototype, 'solveGen', 'model.solve');
timed(C.Model.prototype, 'solveNow', 'model.solveNow');
timed(C.Model.prototype, 'iterate', 'model.iterate');
timed(C.Game.prototype, 'settleDay', 'game.settleDay');
timed(C.Game.prototype, 'monthGen', 'game.monthGen');
timed(C.Game.prototype, 'ensureSettlementTraffic', 'game.ensureTraffic');
timed(C.Game.prototype, 'rebuildSettlementTraffic', 'game.rebuild');
timed(C.Game.prototype, 'jumpGen', 'game.jumpGen');

function open(id) {
  if (!C.geoReady(id)) {
    const t0 = performance.now();
    load('js/geo_' + id + '.js', 60000);
    add('geo.load', performance.now() - t0);
    Object.assign(C.MAPS[id].geo, C.GEOS[id]);
    C.GEOS[id] = C.MAPS[id].geo;
  }
  C.useMap(id);
}
function drainJump(g) {
  const j = g.jumping;
  if (!j) return;
  const it = j.gen;
  for (;;) { const r = it.next(); if (r.done) break; }
  g.jumping = null;
}
const round = v => Math.round(v * 10) / 10;

for (const id of mapList) {
  reset();
  open(id);
  const geoMs = stats['geo.load'] || 0;
  let t0 = performance.now();
  const g = C.Game.create({ mode: 'challenge', seed: 20000101 });
  const createMs = performance.now() - t0;
  const create = {
    total: round(createMs),
    cityGenerate: round(stats['city.generate'] || 0), compile: round(stats['metro.compile'] || 0),
    buildZones: round(stats['model.buildZones'] || 0), buildDemand: round(stats['model.buildDemand'] || 0),
    computeAccess: round(stats['model.computeAccess'] || 0), solve: round(stats['model.solve'] || 0),
    iterate: round(stats['model.iterate'] || 0), geoLoad: round(geoMs),
  };
  const jumpResult = {};
  let restore = null;
  if (warm) {
    const saved = JSON.parse(JSON.stringify(g.serialize()));
    reset();
    const start = performance.now();
    C.Game.restore(saved);
    restore = {
      total: round(performance.now() - start),
      buildDemand: round(stats['model.buildDemand'] || 0), solve: round(stats['model.solve'] || 0),
      iterate: round(stats['model.iterate'] || 0), refresh: round(stats['model.refreshCity'] || 0),
    };
  }
  for (const months of [1, 12]) {
    reset();
    let start = performance.now();
    g.startJump(months);
    drainJump(g);
    jumpResult['m' + months] = {
      total: round(performance.now() - start),
      settleDay: round(stats['game.settleDay'] || 0), month: round(stats['game.monthGen'] || 0),
      ensure: round(stats['game.ensureTraffic'] || 0), rebuild: round(stats['game.rebuild'] || 0),
      solve: round(stats['model.solve'] || 0), iterate: round(stats['model.iterate'] || 0),
      refresh: round(stats['model.refreshCity'] || 0), buildZones: round(stats['model.buildZones'] || 0),
    };
  }
  console.log(JSON.stringify({ map: id, cores, memory: mem, create, restore, jump: jumpResult }, null, 2));
}
process.exit(0);