// 游戏运行时会用到的 WebAssembly 模块。
// 二进制内联为 base64，直接用 file:// 双击 index.html 也能同步实例化，不依赖 fetch。
// js/wasm/*.wasm 是构建产物：align/cells 来自 js/wasm/*.wat，repo-button 来自 js/c/repo-button.c，
// math/geo/fill 来自 js/c/math.c、js/c/geo.c 与 js/c/fill.c；raster 来自手写 js/wasm/raster.wast；道路与空间索引内核来自 Rust（road.rs / spatial.rs）。
(function (root) {
  const CM = root.CM = root.CM || {};

  function decodeBase64(b64) {
    if (typeof atob === 'function') {
      const bin = atob(b64);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    }
    if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(b64, 'base64'));
    throw new Error('base64 decoder unavailable');
  }

  function instantiate(b64) {
    const bytes = decodeBase64(b64);
    const module = new WebAssembly.Module(bytes);
    return new WebAssembly.Instance(module, {}).exports;
  }
  function safeInstantiate(b64) {
    try { return instantiate(b64); } catch (err) { return null; }
  }

  const ALIGN_WASM = 'AGFzbQEAAAABBwFgAn9/AX8DAgEABw4BCmFsaWduX3pvbmUAAAoSARAAIAAgAWpBAWsgAW4gAWwL';
  const CELLS_WASM = 'AGFzbQEAAAABBwFgAn9/AX8DAgEABwkBBWNlbGxzAAAKCQEHACAAIAFsCw==';
  const REPO_WASM = 'AGFzbQEAAAABBwFgAn9/AX8DAgEABAUBcAEBAQUDAQACBggBfwFBkIgECwcXAgZtZW1vcnkCAApyZXBvX2NsaWNrAAAKOQE3AQJ/QQAhAgJAAkBBACgCgIiAgAAiA0UNACAAIANrIAFJDQELQQAgADYCgIiAgABBASECCyACCw==';
  const MATH_WASM = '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';
  const GEO_WASM = 'AGFzbQEAAAABDgNgAABgAAF/YAJ/fwF/AwUEAAEBAgQFAXABAQEFAwEAOAZHCn8BQbCL3AELfwBBgAgLfwBBsIvYAQt/AEGwi9gBC38AQbCL3AELfwBBgAgLfwBBsIvcAQt/AEGAgOABC38AQQALfwBBAQsH6gEPBm1lbW9yeQIAEV9fd2FzbV9jYWxsX2N0b3JzAAAKZ2VvX2luX3B0cgABC2dlb19vdXRfcHRyAAIPZ2VvX3Ntb290aF9yaW5nAAMZX19pbmRpcmVjdF9mdW5jdGlvbl90YWJsZQEADF9fZHNvX2hhbmRsZQMBCl9fZGF0YV9lbmQDAgtfX3N0YWNrX2xvdwMDDF9fc3RhY2tfaGlnaAMEDV9fZ2xvYmFsX2Jhc2UDBQtfX2hlYXBfYmFzZQMGCl9faGVhcF9lbmQDBw1fX21lbW9yeV9iYXNlAwgMX190YWJsZV9iYXNlAwkKpBsEAgALCABBgIiAgAALCABBgIiQgAALjBsKBn8BfAF/BHwBfwJ8BH0CfAJ/AX4CQAJAIABB//99akGHgH5JDQAgAEF/aiECQYCIgIAAIQNBAiEEQQAhBUEAIQZBACEHA0AgAyoCALsiCCAAIAdqQX9qIABvQQN0IglBgIiAgABqKgIAu6EiCpogCiAKRAAAAAAAAAAAYxsgA0EEaioCALsiCyAJQYSIgIAAaioCALuhIgyaIAwgDEQAAAAAAAAAAGMboCENQQAgBCACIAdGG0ECdCIJQYCIgIAAaioCALsgCKEiCEQAAAAAAAAAAGEgCUGEiICAAGoqAgC7IAuhIgtEAAAAAAAAAABhciEJAkAgCkQAAAAAAAAAAGEgDEQAAAAAAAAAAGFyIg5BAUcNACANRDMzMzMzM9M/ZUUNACAGQQN0QZCIoIAAaiANOQMAIAZBAWohBgsCQCAOIAlxQQFHDQAgDUQzMzMzMzPTP2VFDQAgCJogCCAIRAAAAAAAAAAAYxsgC5ogCyALRAAAAAAAAAAAYxugRDMzMzMzM9M/ZUUNACAKIAiiIAwgC6KgRAAAAAAAAAAAYg0AIAVBAWohBQsgA0EIaiEDIARBAmohBCAAIAdBAWoiB0cNAAtBACEDIAC4RLgehetRuL4/oiAFt2QNASAGRQ0BAkAgBkECSA0AIAZBAXYhDgNAAkAgDiICQX9qIg5BAXQiA0EBciIHIAZODQAgDiEEA0ACQAJAIANBAmoiCSAGSA0AIAchAwwBCyAHIQMgB0EDdEGQiKCAAGorAwAgCUEDdEGQiKCAAGorAwBjRQ0AIAkhAwsgBEEDdEGQiKCAAGoiBysDACIKIANBA3RBkIiggABqIgQrAwAiDGNFDQEgByAMOQMAIAQgCjkDACADIQQgA0EBdCIDQQFyIgcgBkgNAAsLIAJBAUoNAAtBACsDkIiggAAhCkEAIAZBf2oiA0EDdEGQiKCAAGoiBysDADkDkIiggAAgByAKOQMAIAZBAkYNAANAIAMhBEEAIQNBASEHQQAhCQNAAkACQCADQQJqIg4gBEgNACAHIQMMAQsgByEDIAdBA3RBkIiggABqKwMAIA5BA3RBkIiggABqKwMAY0UNACAOIQMLAkAgCUEDdEGQiKCAAGoiBysDACIKIANBA3RBkIiggABqIgkrAwAiDGNFDQAgByAMOQMAIAkgCjkDACADIQkgA0EBdCIDQQFyIgcgBEgNAQsLQQArA5CIoIAAIQpBACAEQX9qIgNBA3RBkIiggABqIgcrAwA5A5CIoIAAIAcgCjkDACAEQQJLDQALCyAGQQJ0QXhxQZCIoIAAaisDACIKRAAAAAAAAJA/IApEAAAAAAAAkD9kGyIPRAAAAAAAAARAoiIKRDMzMzMzM9M/IApEMzMzMzMz0z9kGyEQQQAhBkGAiICAACEDQQAhBwJAA0AgACAGRg0BIANBBGoqAgAiEbshCyAGQQFqIgYgAHBBA3QiBEGEiICAAGoqAgAiErshCCAEQYCIgIAAaioCACITuyEKIAMqAgAiFLshDAJAAkACQAJAIBQgE1sNACARIBJcDQELIAogDKEiDZogDSANRAAAAAAAAAAAYxsgCCALoSINmiANIA1EAAAAAAAAAABjG6AgEGVFDQAgCyAIoEQAAAAAAADgP6IhCCAMIAqgRAAAAAAAAOA/oiEKIAdFDQEgB0F/akEDdCIEQZCIsIAAaisDACAKoSIMmiAMIAxEAAAAAAAAAABjG0SN7bWg98awPmNFDQEgBEHQiNCAAGorAwAgCKEiDJogDCAMRAAAAAAAAAAAYxtEje21oPfGsD5jRQ0BDAILAkACQCAHRQ0AIAdBf2pBA3QiBEGQiLCAAGorAwAiFSAMoSINmiANIA1EAAAAAAAAAABjG0SN7bWg98awPmNFDQAgBEHQiNCAAGorAwAiFiALoSINmiANIA1EAAAAAAAAAABjG0SN7bWg98awPmNFDQAgFiELIBUhDAwBCyAHQQN0IgRB0IjQgABqIAs5AwAgBEGQiLCAAGogDDkDACAHQQFqIQcLIAdFDQAgDCAKoSIMmiAMIAxEAAAAAAAAAABjG0SN7bWg98awPmNFDQAgCyAIoSIMmiAMIAxEAAAAAAAAAABjG0SN7bWg98awPmMNAQsgB0EDdCIEQdCI0IAAaiAIOQMAIARBkIiwgABqIAo5AwAgB0EBaiEHCyADQQhqIQMgB0GGgARIDQAMAgsLIAdBBEgNACAHQX9qIQ4gEEQzMzMzMzPzP6IhDEEAIQZBACEDA0BBASEJIANBAWohBAJAIAZBkIiwgABqKwMAIgggByADakF/aiAHb0EDdCIAQZCIsIAAaisDAKEiCiAKoiAGQdCI0IAAaisDACILIABB0IjQgABqKwMAoSIKIAqioJ8gDGQNAEEAIAQgDiADRhtBA3QiCUGQiLCAAGorAwAgCKEiCiAKoiAJQdCI0IAAaisDACALoSIKIAqioJ8gDGQhCQsgA0GQifCAAGogCToAACAGQQhqIQYgBCEDIAcgBEcNAAtBACAHayEJIAdBA3QhF0EAIRgDQEEAIQNBASEGQQAhBANAIANBoIn0gABqIgAgA0GQiLCAAGorAwAiCjkDACADQeCJlIEAaiIOIANB0IjQgABqKwMAIgw5AwACQCAGQY+J8IAAai0AAA0AIAAgBkEAIAkgBmobQQN0IgJBkIiwgABqKwMARAAAAAAAANA/oiAHIAZqQX5qIAdvQQN0IgVBkIiwgABqKwMARAAAAAAAANA/oiAKRAAAAAAAAOA/oqCgOQMAIA4gAkHQiNCAAGorAwBEAAAAAAAA0D+iIAVB0IjQgABqKwMARAAAAAAAANA/oiAMRAAAAAAAAOA/oqCgOQMACyAEQQFqIQQgA0EIaiEDIAkgBkEBaiIGakEBRw0ACwJAIBdFIgMNAEGQiLCAAEGgifSAACAX/AoAAAsCQCADDQBB0IjQgABB4ImUgQAgF/wKAAALIBhBAWoiGEEDRw0AC0EAIQMCQCAHRQ0AQaCKtIEAQQAgB/wLAAtEexSuR+F6hD9EuB6F61G4nj8gD0QzMzMzMzPDP6IiCiAKRLgehetRuJ4/ZBsgCkR7FK5H4XqEP2MbIRYgB0ECIAdBAkobQX9qIgZBfnEhDiAGQQFxIQJBACsD0IjQgAAhDEEAKwOQiLCAACEIRAAAAAAAAPC/IQpBACEFQQEhBgNAIANBoIiwgABqKwMAIAihIgsgC6IgA0HgiNCAAGorAwAgDKEiCyALoqAiCyADQZiIsIAAaisDACAIoSINIA2iIANB2IjQgABqKwMAIAyhIg0gDaKgIg0gCiANIApkIgQbIgogCyAKZCIJGyEKIAZBAWoiACAGIAUgBBsgCRshBSAGQQJqIQYgA0EQaiEDIAAgDkcNAAsCQCACRQ0AIAYgBSADQZiIsIAAaisDACAIoSIIIAiiIANB2IjQgABqKwMAIAyhIgwgDKKgIApkGyEFC0EAQQE6AKCKtIEAIAVBoIq0gQBqQQE6AABBASEDA0BBACAFIAcgA0EBcSIYGzYCtIq4gQBBAEEAIAUgGBs2ArCKuIEAQQEhAANAAkAgACIOQX9qIgBBA3QiA0G0iriBAGooAgAiCSADQbCKuIEAaiICKAIAIgNrQQJIDQAgAyAHbyEGIAkgB28hBCADQQFqIgMgCU4NAESV1iboCy4RPiAEQQN0IgRBkIiwgABqKwMAIAZBA3QiBkGQiLCAAGorAwAiC6EiCiAKoiAEQdCI0IAAaisDACAGQdCI0IAAaisDACINoSIIIAiioCIMnyAMRAAAAAAAAAAAYRshFSAKmiEQQX8hBiAWIQoDQCADIAdvQQN0IgRBkIiwgABqKwMAIAuhIAiiIARB0IjQgABqKwMAIA2hIBCioCIMmiAMIAxEAAAAAAAAAABjGyAVoyIMIAogDCAKZCIEGyEKIAMgBiAEGyEGIAkgA0EBaiIDRw0ACyAGQX9MDQAgAiAGNgIEIAYgB3BBoIq0gQBqQQE6AAAgDkEDdCIDQbSKuIEAaiAJNgIAIANBsIq4gQBqIAY2AgAgDkGGgARLDQMgDkEBaiEACyAAQQBKDQALQQAhAyAYDQALIAdBASAHQQFKGyEJQQAhBkEAIQdBACEDA0ACQCAHQaCKtIEAai0AAEUNACADQQN0IgRBgIiQgABqIAZBkIiwgABqKwMAtjgCACAEQYSIkIAAaiAGQdCI0IAAaisDALY4AgAgA0EBaiEDCyAGQQhqIQYgCSAHQQFqIgdHDQALIANBA0gNAEQAAAAAAAAAACEKQYCIkIAAIQYgAyEHQQIhBANAIAogBioCALtBACAEIAdBAUYbQQJ0IglBhIiQgABqKgIAu6IgCUGAiJCAAGoqAgC7IAZBBGoqAgC7oqGgIQogBkEIaiEGIARBAmohBCAHQX9qIgcNAAsgCkQAAAAAAAAAAGENASABQQBHIApEAAAAAAAAAABkc0UNASADQQF2IQQgA0EDdEH4h5CAAGohBkGAiJCAACEHA0AgBykDACEZIAcgBioCADgCACAHQQRqIAZBBGoqAgA4AgAgBiAZNwMAIAdBCGohByAGQXhqIQYgBEF/aiIEDQAMAgsLQQAhAwsgAws=';
  const RASTER_WASM = 'AGFzbQEAAAABHQNgDH9/f398fHx8fHx8fwBgA39/fwBgA39/fwF/AwQDAAECBQQBANgBByEDBm1lbW9yeQIACnN0cm9rZV9ydW4AAAdzZGZfcnVuAAIK0ggDrgIEA3wCfwZ8AX8gBiAEoSEMIAcgBaEhDSAMIAyiIA0gDaKgIQ5BACEQAkADQCAQIAFODQFBACEPAkADQCAPIABODQEgDyACardEAAAAAAAA4D+gIREgECADardEAAAAAAAA4D+gIRIgDkQAAAAAAAAAAGQEQCARIAShIAyiIBIgBaEgDaKgIA6jIRMFRAAAAAAAAAAAIRMLIBNEAAAAAAAAAABjBEBEAAAAAAAAAAAhEwsgE0QAAAAAAADwP2QEQEQAAAAAAADwPyETCyAEIAmhIAwgE6KgIBEgCaGhIRQgBSAKoSANIBOioCASIAqhoSEVIBQgFKIgFSAVoqAhFiAWIAhlBEAgECAAbCAPaiEXIBcgCzoAAAsgD0EBaiEPDAALCyAQQQFqIRAMAAsLC/gDAwR/AnwBf0EAIQQCQANAIAQgAk4NAUEAIQMCQANAIAMgAU4NASAEIAFsIANqIQUgACAFQQJ0aiEGIAYqAgC7IQcgA0EASgRAIAZBBGsqAgC7RAAAAAAAAPA/oCEIIAcgCKQhBwsgBEEASgRAIAYgAUECdGshCSAJKgIAu0QAAAAAAADwP6AhCCAHIAikIQcgA0EASgRAIAlBBGsqAgC7RBsN4C2QoPY/oCEIIAcgCKQhBwsgAyABQQFrSARAIAlBBGoqAgC7RBsN4C2QoPY/oCEIIAcgCKQhBwsLIAYgB7Y4AgAgA0EBaiEDDAALCyAEQQFqIQQMAAsLIAJBAWshBAJAA0AgBEEASA0BIAFBAWshAwJAA0AgA0EASA0BIAQgAWwgA2ohBSAAIAVBAnRqIQYgBioCALshByADIAFBAWtIBEAgBkEEaioCALtEAAAAAAAA8D+gIQggByAIpCEHCyAEIAJBAWtIBEAgBiABQQJ0aiEJIAkqAgC7RAAAAAAAAPA/oCEIIAcgCKQhByADIAFBAWtIBEAgCUEEaioCALtEGw3gLZCg9j+gIQggByAIpCEHCyADQQBKBEAgCUEEayoCALtEGw3gLZCg9j+gIQggByAIpCEHCwsgBiAHtjgCACADQQFrIQMMAAsLIARBAWshBAwACwsLpQIDA38CfAN/QYCAwAAhCEGAgMACIQlBgIDABCEKQQAhAwJAA0AgAyAATg0BIAMtAAAhBSAFQQBKBEBEAAAAAAAAAAAhB0QAAAAAZc3NQSEGBUQAAAAAZc3NQSEHRAAAAAAAAAAAIQYLIAggA0ECdGohBCAEIAe2OAIAIAkgA0ECdGohBCAEIAa2OAIAIANBAWohAwwACwsgCCABIAIQASAJIAEgAhABQQAhAwJAA0AgAyAATg0BIAMtAAAhBSAFQQBKBEAgCSADQQJ0aiEEIAQqAgC7RAAAAAAAAOA/oSEGIAaaIQcFIAggA0ECdGohBCAEKgIAu0QAAAAAAADgP6EhBwsgCiADQQJ0aiEEIAQgB7Y4AgAgA0EBaiEDDAALC0GAgMAECw==';
  const RASTER_PRED_WASM = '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';
  const FILL_WASM = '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';

  const canWasm = typeof WebAssembly !== 'undefined';
  const alignExports = canWasm ? safeInstantiate(ALIGN_WASM) : null;
  const cellsExports = canWasm ? safeInstantiate(CELLS_WASM) : null;
  const repoExports = canWasm ? safeInstantiate(REPO_WASM) : null;
  const mathExports = canWasm ? safeInstantiate(MATH_WASM) : null;
  const geoExports = canWasm ? safeInstantiate(GEO_WASM) : null;
  const rasterExports = canWasm ? safeInstantiate(RASTER_WASM) : null;
  const rasterPredExports = canWasm ? safeInstantiate(RASTER_PRED_WASM) : null;
  const fillExports = canWasm ? safeInstantiate(FILL_WASM) : null;
  const MAX_FILL_CELLS = 1310720, MAX_FILL_PTS = 65536, MAX_FILL_RINGS = 2048;
  const MAX_COV_CELLS = 131072, MAX_SDF_CELLS = 1310720;

  let segT = 0;
  const mathApi = mathExports ? {
    // C -> Wasm：哈希/噪声（util.js 的 U.hash2 / U.noise2 / U.fbm）
    hash2(x, y, s) { return mathExports.math_hash2(+x, +y, +s); },
    noise2(x, y, seed) { return mathExports.math_noise2(+x, +y, +seed); },
    fbm(x, y, seed, oct) { return mathExports.math_fbm(+x, +y, +seed, oct | 0); },
    // 标量工具：clamp / lerp / smooth / easeInOut / dist
    clamp(v, a, b) { return mathExports.math_clamp(+v, +a, +b); },
    lerp(a, b, t) { return mathExports.math_lerp(+a, +b, +t); },
    smooth(t) { return mathExports.math_smooth(+t); },
    easeInOut(t) { return mathExports.math_ease_in_out(+t); },
    dist(ax, ay, bx, by) { return mathExports.math_dist(+ax, +ay, +bx, +by); },
    // 点到线段距离；U._t 通过 segT 取回
    distToSeg(px, py, ax, ay, bx, by) {
      const d = mathExports.math_dist_to_seg(+px, +py, +ax, +ay, +bx, +by);
      segT = mathExports.math_dist_to_seg_t();
      return d;
    },
    segT() { return segT; },
    segIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
      return mathExports.math_seg_intersect(+ax, +ay, +bx, +by, +cx, +cy, +dx, +dy) !== 0;
    }
  } : null;

  const MAX_GEO_RING = 32768;

  CM.Wasm = {
    enabled: !!(alignExports && cellsExports && repoExports && mathExports && geoExports && rasterExports),
    math: mathApi,
    // 把地图宽/高向上补齐到 zone 的整数倍（WASM 导出 align_zone）
    alignZone(n, zone) {
      const z = (zone | 0) > 0 ? (zone | 0) : 1;
      const v = n | 0;
      if (alignExports) return alignExports.align_zone(v, z);
      return Math.ceil(v / z) * z;
    },
    // 地图格数 = 宽 × 高（WASM 导出 cells）
    cells(w, h) {
      const W = w | 0, H = h | 0;
      if (cellsExports) return cellsExports.cells(W, H);
      return W * H;
    },
    // 主菜单“打开仓库”按钮的点击防抖（C 编译的 WASM 导出 repo_click）
    repoClick(now, cooldown) {
      const c = (cooldown | 0) > 0 ? (cooldown | 0) : 400;
      if (repoExports) return repoExports.repo_click(now >>> 0, c >>> 0) !== 0;
      return true;
    },
    // 地图岸线/公园轮廓平滑（C 编译的 WASM 导出 geo_smooth_ring，对应 Geo.smoothRing）
    smoothRing(p, outer) {
      if (!geoExports) return null;
      const n = p.length >> 1;
      if (n < 8 || n > MAX_GEO_RING) return null;
      const mem = geoExports.memory.buffer;
      const inPtr = geoExports.geo_in_ptr() >>> 0;
      if (inPtr + n * 8 > mem.byteLength) return null;
      const inView = new Float32Array(mem, inPtr, n * 2);
      for (let i = 0; i < n * 2; i++) inView[i] = p[i];
      const outn = geoExports.geo_smooth_ring(n, outer ? 1 : 0) | 0;
      if (outn < 3) return null;
      const after = geoExports.memory.buffer;
      const outPtr = geoExports.geo_out_ptr() >>> 0;
      if (outPtr + outn * 8 > after.byteLength) return null;
      const out = new Float32Array(outn * 2);
      out.set(new Float32Array(after, outPtr, outn * 2));
      return out;
    },
    // 地形粗线栅格化（手写 WAT raster.wast -> raster.wasm 导出 stroke_run；带条件判断的路径用 Rust raster_pred.wasm）
    stroke(mask, FW, FH, S, p, hw, val, origin, mode) {
      mode = mode | 0;
      const is16 = mask instanceof Uint16Array;
      const okMask = mask instanceof Uint8Array || is16;
      const okVal = is16 ? val >= 0 && val <= 65535 : val >= 0 && val <= 255;
      if (!okMask || !okVal || p.length < 4) return false;
      const maxCells = 1048576;
      const ox = origin ? origin[0] * S : 0, oy = origin ? origin[1] * S : 0;
      const r = hw * S, r2 = r * r, segs = [];
      for (let k = 0; k + 3 < p.length; k += 2) {
        const ax = p[k] * S, ay = p[k + 1] * S, bx = p[k + 2] * S, by = p[k + 3] * S;
        const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - r));
        const x1 = Math.min(FW - 1, Math.ceil(Math.max(ax, bx) + r));
        const y0 = Math.max(0, Math.floor(Math.min(ay, by) - r));
        const y1 = Math.min(FH - 1, Math.ceil(Math.max(ay, by) + r));
        if (x1 < x0 || y1 < y0) continue;
        const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
        if (bw * bh > maxCells) return false;
        segs.push([x0, y0, bw, bh, ax, ay, bx, by]);
      }
      if (mode > 0) {
        if (!rasterPredExports) return false;
        const mem = rasterPredExports.memory.buffer;
        const ptr = rasterPredExports.buf_ptr() >>> 0;
        const view = is16 ? new Uint16Array(mem, ptr, maxCells) : new Uint8Array(mem, ptr, maxCells);
        for (const s of segs) {
          const x0 = s[0], y0 = s[1], bw = s[2], bh = s[3];
          for (let y = 0; y < bh; y++) {
            const src = (y0 + y) * FW + x0;
            view.set(mask.subarray(src, src + bw), y * bw);
          }
          rasterPredExports.stroke_pred(bw, bh, x0, y0, s[4], s[5], s[6], s[7], r2, ox, oy, val | 0, mode, is16 ? 1 : 0);
          for (let y = 0; y < bh; y++) mask.set(view.subarray(y * bw, (y + 1) * bw), (y0 + y) * FW + x0);
        }
        return true;
      }
      if (!rasterExports || is16) return false;
      const mem = rasterExports.memory.buffer;
      const view = new Uint8Array(mem, 0, maxCells);
      for (const s of segs) {
        const x0 = s[0], y0 = s[1], bw = s[2], bh = s[3];
        for (let y = 0; y < bh; y++) {
          const src = (y0 + y) * FW + x0;
          view.set(mask.subarray(src, src + bw), y * bw);
        }
        rasterExports.stroke_run(bw, bh, x0, y0, s[4], s[5], s[6], s[7], r2, ox, oy, val);
        for (let y = 0; y < bh; y++) mask.set(view.subarray(y * bw, (y + 1) * bw), (y0 + y) * FW + x0);
      }
      return true;
    },
    // 3×3 加权模糊（中心权重 2，其余 1），结果与 Renderer.streetField 的 JS 循环逐位一致
    blur3(a, w, h) {
      if (!rasterPredExports) return null;
      const n = (w | 0) * (h | 0);
      if (n <= 0 || n > 1048576) return null;
      const mem = rasterPredExports.memory.buffer, ptr = rasterPredExports.buf_ptr() >>> 0;
      if (ptr + n * 8 > mem.byteLength) return null;
      const src = new Float32Array(mem, ptr, n);
      src.set(a.subarray(0, n));
      if (!rasterPredExports.blur3(w | 0, h | 0)) return null;
      const out = new Float32Array(n);
      out.set(new Float32Array(rasterPredExports.memory.buffer, ptr + 1048576 * 4, n));
      return out;
    },
    // 5×5 路网密度求和（facility.js roadField），与 JS 循环逐位一致
    box5(a, w, h) {
      if (!rasterPredExports || !rasterPredExports.box5) return null;
      const n = (w | 0) * (h | 0);
      if (n <= 0 || n > 1048576) return null;
      const mem = rasterPredExports.memory.buffer, ptr = rasterPredExports.buf_ptr() >>> 0;
      if (ptr + n * 8 > mem.byteLength) return null;
      new Float32Array(mem, ptr, n).set(a.subarray(0, n));
      if (!rasterPredExports.box5(w | 0, h | 0)) return null;
      const out = new Float32Array(n);
      out.set(new Float32Array(rasterPredExports.memory.buffer, ptr + 1048576 * 4, n));
      return out;
    },
    // 地面山体纹理（对应 GroundGL.syncHill）：lu/region 为 Uint8Array，调色板为 3 个 [r,g,b]
    hillTex(lu, region, sandReg, hillPal, sandPal, w, h) {
      if (!rasterPredExports || !rasterPredExports.hill_tex) return null;
      const fw = w | 0, fh = h | 0, n = fw * fh;
      if (n <= 0 || 6 * n + 320 > 1048576 * 8 || lu.length < n || region.length < n) return null;
      const mem = rasterPredExports.memory.buffer, ptr = rasterPredExports.buf_ptr() >>> 0;
      const p8 = new Uint8Array(mem, ptr, 2 * n + 320);
      p8.set(lu.subarray(0, n), 0); p8.set(region.subarray(0, n), n);
      for (let k = 0; k < 3; k++) { const a = hillPal[k], b = sandPal[k]; p8[2 * n + k * 3] = a[0]; p8[2 * n + k * 3 + 1] = a[1]; p8[2 * n + k * 3 + 2] = a[2]; p8[2 * n + 9 + k * 3] = b[0]; p8[2 * n + 9 + k * 3 + 1] = b[1]; p8[2 * n + 9 + k * 3 + 2] = b[2]; }
      for (let k = 0; k < 256 && k < sandReg.length; k++) p8[2 * n + 32 + k] = sandReg[k] ? 1 : 0;
      const any = rasterPredExports.hill_tex(fw, fh);
      const data = new Uint8Array(n * 4);
      data.set(new Uint8Array(rasterPredExports.memory.buffer, ptr + 2 * n + 320, n * 4));
      return { data, any: any !== 0 };
    },
    // 有符号距离场（raster.wasm 导出 sdf_run，对应 Geo.sdf）；输入可为 Uint8/Uint16 掩码
    sdf(mask, FW, FH) {
      if (!rasterExports) return null;
      const n = (FW * FH) | 0;
      if (n <= 0 || n > 1048576) return null;
      const mem = rasterExports.memory.buffer;
      const inView = new Uint8Array(mem, 0, n);
      for (let i = 0; i < n; i++) inView[i] = mask[i] > 0 ? 1 : 0;
      const outOff = rasterExports.sdf_run(n, FW | 0, FH | 0) | 0;
      const out = new Float32Array(n);
      out.set(new Float32Array(rasterExports.memory.buffer, outOff, n));
      return out;
    },
    // 多边形扫描线填充（C 编译的 fill.wasm 导出 fill_feature，对应 Geo.fill）
    // 逐要素把环点拷进 wasm 暂存区，整张掩码只拷贝一次；任何超限都返回 false
    // 且不改动原 mask，由 Geo.fill 的 JS 原版完整兜底。
    fill(mask, FW, FH, S, feats, valueOf) {
      if (!fillExports) return false;
      const is8 = mask instanceof Uint8Array, is16 = mask instanceof Uint16Array;
      if (!is8 && !is16) return false;
      const fw = FW | 0, fh = FH | 0, n = fw * fh;
      if (fw <= 0 || fh <= 0 || n > MAX_FILL_CELLS || mask.length < n) return false;
      const work = [];
      for (let fi = 0; fi < feats.length; fi++) {
        const f = feats[fi], val = valueOf ? valueOf(f, fi) : 1;
        if (!val) continue;
        const bb = f.bbox; if (!bb) continue;
        const y0 = Math.max(0, Math.floor(bb[1] * S)), y1 = Math.min(fh - 1, Math.ceil(bb[3] * S));
        if (!Number.isFinite(y0) || !Number.isFinite(y1) || y0 > y1) continue;
        const rings = f.rings, nr = rings.length;
        if (nr > MAX_FILL_RINGS) return false;
        let total = 0;
        for (let ri = 0; ri < nr; ri++) {
          total += rings[ri].p.length >> 1;
          if (total > MAX_FILL_PTS || total > 65536) return false;
        }
        if (!(val >= -2147483648 && val <= 2147483647)) return false;
        work.push({ rings: rings, nr: nr, y0: y0, y1: y1, val: +val });
      }
      if (!work.length) return true;
      const mem = fillExports.memory.buffer;
      const maskPtr = fillExports.fill_mask_ptr() >>> 0;
      if (is8) new Uint8Array(mem, maskPtr, n).set(mask); else new Uint16Array(mem, maskPtr, n).set(mask);
      const ptsPtr = fillExports.fill_pts_ptr() >>> 0;
      const ringsPtr = fillExports.fill_rings_ptr() >>> 0;
      const ptsView = new Float32Array(mem, ptsPtr, MAX_FILL_PTS * 2);
      const ringsView = new Int32Array(mem, ringsPtr, MAX_FILL_RINGS);
      const bytes = is8 ? 1 : 2;
      for (let wi = 0; wi < work.length; wi++) {
        const w = work[wi];
        let off = 0;
        for (let ri = 0; ri < w.nr; ri++) {
          const p = w.rings[ri].p, cnt = p.length >> 1;
          ptsView.set(p, off * 2);
          ringsView[ri] = cnt;
          off += cnt;
        }
        if (!fillExports.fill_feature(w.nr, fw, fh, +S, w.y0 | 0, w.y1 | 0, w.val, bytes)) return false;
      }
      const after = fillExports.memory.buffer;
      if (is8) mask.set(new Uint8Array(after, maskPtr, n)); else mask.set(new Uint16Array(after, maskPtr, n));
      return true;
    },
    // 每格覆盖率（fill.wasm 导出 fill_coverage，对应无回调的 Geo.coverage）
    coverage(mask, FW, S, W, H, test) {
      if (test || !fillExports) return null;
      const is8 = mask instanceof Uint8Array, is16 = mask instanceof Uint16Array;
      if (!is8 && !is16) return null;
      const fw = FW | 0, s = S | 0, w = W | 0, h = H | 0;
      if (fw <= 0 || s <= 0 || w <= 0 || h <= 0) return null;
      const srcN = fw * (h * s), outN = w * h;
      if (srcN > MAX_FILL_CELLS || outN > MAX_COV_CELLS || w * s > fw || mask.length < srcN) return null;
      const mem = fillExports.memory.buffer;
      const maskPtr = fillExports.fill_mask_ptr() >>> 0;
      if (is8) new Uint8Array(mem, maskPtr, srcN).set(mask.subarray(0, srcN));
      else new Uint16Array(mem, maskPtr, srcN).set(mask.subarray(0, srcN));
      if (!fillExports.fill_coverage(fw, s, w, h, is8 ? 1 : 2)) return null;
      const outPtr = fillExports.cov_out_ptr() >>> 0;
      const out = new Float32Array(outN);
      out.set(new Float32Array(fillExports.memory.buffer, outPtr, outN));
      return out;
    },
    // 大地图有符号距离场（fill.wasm 导出 fill_sdf）；手写 WAT 的 sdf 处理
    // 不超过 1,048,576 像素的图，超过时由这里接手，再不行回退 JS。
    sdfC(mask, FW, FH) {
      if (!fillExports) return null;
      const is8 = mask instanceof Uint8Array, is16 = mask instanceof Uint16Array;
      if (!is8 && !is16) return null;
      const fw = FW | 0, fh = FH | 0, n = fw * fh;
      if (fw <= 0 || fh <= 0 || n > MAX_SDF_CELLS || n > MAX_FILL_CELLS || mask.length < n) return null;
      const mem = fillExports.memory.buffer;
      const maskPtr = fillExports.fill_mask_ptr() >>> 0;
      if (is8) new Uint8Array(mem, maskPtr, n).set(mask); else new Uint16Array(mem, maskPtr, n).set(mask);
      if (!fillExports.fill_sdf(fw, fh, is8 ? 1 : 2)) return null;
      const outPtr = fillExports.sdf_out_ptr() >>> 0;
      const out = new Float32Array(n);
      out.set(new Float32Array(fillExports.memory.buffer, outPtr, n));
      return out;
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
