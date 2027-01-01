//! Predicate-capable polyline rasterizer used by `Geo.stroke` (water grids, street/rail masks).
//! Compiled to wasm32-unknown-unknown and embedded by `js/wasm-runtime.js`.
//! Keeps the exact f64 math of the JS fallback while avoiding per-pixel JS callbacks.
#![no_std]
use core::panic::PanicInfo;

#[panic_handler]
fn panic(_: &PanicInfo) -> ! { loop {} }

const MAX_CELLS: usize = 1_048_576;

#[repr(align(8))]
struct Buf([u8; MAX_CELLS * 8]);
static mut BUF: Buf = Buf([0; MAX_CELLS * 8]);

#[no_mangle]
pub extern "C" fn buf_ptr() -> *mut u8 {
    unsafe { BUF.0.as_mut_ptr() }
}

/// Exact f32 3x3 weighted blur (center weight 2, otherwise 1), identical operation order to
/// Renderer.streetField's JS blur. Reads source f32 array at buf_ptr(), writes destination at
/// buf_ptr() + MAX_CELLS*4.
#[no_mangle]
pub extern "C" fn blur3(w: i32, h: i32) -> i32 {
    let w = w as usize; let h = h as usize;
    if w == 0 || h == 0 || w * h > MAX_CELLS { return 0; }
    let base = unsafe { BUF.0.as_mut_ptr() };
    let src = base as *const f32;
    let dst = unsafe { base.add(MAX_CELLS * 4) } as *mut f32;
    let mut j = 0usize;
    while j < h {
        let v0 = if j > 0 { j - 1 } else { 0 };
        let v1 = if j + 1 < h { j + 1 } else { h - 1 };
        let mut i = 0usize;
        while i < w {
            let u0 = if i > 0 { i - 1 } else { 0 };
            let u1 = if i + 1 < w { i + 1 } else { w - 1 };
            let mut s = 0.0f64;
            let mut v = v0;
            while v <= v1 {
                let mut u = u0;
                while u <= u1 {
                    let a = unsafe { core::ptr::read_unaligned(src.add(v * w + u)) } as f64;
                    let k = if u == i && v == j { 2.0 } else { 1.0 };
                    s += a * k;
                    u += 1;
                }
                v += 1;
            }
            unsafe { core::ptr::write_unaligned(dst.add(j * w + i), s as f32) };
            i += 1;
        }
        j += 1;
    }
    1
}

#[inline(always)]
unsafe fn rd(p: *const u16, i: usize) -> u16 { core::ptr::read_unaligned(p.add(i)) }
#[inline(always)]
unsafe fn wr(p: *mut u16, i: usize, v: u16) { core::ptr::write_unaligned(p.add(i), v) }

/// mode: 1 = (!v || v > 30000), 2 = (v === 0), 3 = (v < 2), 0 = always.
/// wide: 0 = u8 cells, 1 = u16 cells.
#[no_mangle]
pub extern "C" fn stroke_pred(
    bw: i32, bh: i32, x0: i32, y0: i32,
    ax: f64, ay: f64, bx: f64, by: f64,
    r2: f64, ox: f64, oy: f64,
    val: u32, mode: i32, wide: i32,
) -> i32 {
    let bw = bw as usize; let bh = bh as usize;
    if bw == 0 || bh == 0 || bw * bh > MAX_CELLS { return 0; }
    let dx = bx - ax; let dy = by - ay;
    let len = dx * dx + dy * dy;
    let p8 = unsafe { BUF.0.as_mut_ptr() };
    let p16 = p8 as *mut u16;
    let mut y = 0usize;
    while y < bh {
        let py = (y as f64) + (y0 as f64) + 0.5;
        let mut x = 0usize;
        while x < bw {
            let px = (x as f64) + (x0 as f64) + 0.5;
            let mut t = if len > 0.0 {
                ((px - ax) * dx + (py - ay) * dy) / len
            } else { 0.0 };
            if t < 0.0 { t = 0.0; } else if t > 1.0 { t = 1.0; }
            let qx = (ax - ox) + dx * t - (px - ox);
            let qy = (ay - oy) + dy * t - (py - oy);
            if qx * qx + qy * qy <= r2 {
                let idx = y * bw + x;
                let cur: u32 = if wide != 0 { unsafe { rd(p16, idx) as u32 } } else { unsafe { *p8.add(idx) as u32 } };
                let ok = match mode {
                    1 => cur == 0 || cur > 30000,
                    2 => cur == 0,
                    3 => cur < 2,
                    _ => true,
                };
                if ok {
                    if wide != 0 { unsafe { wr(p16, idx, val as u16) } } else { unsafe { *p8.add(idx) = val as u8 } }
                }
            }
            x += 1;
        }
        y += 1;
    }
    1
}

/// 5x5 box sum of a Float32 field, identical to facility.js roadField. Source at buf_ptr(),
/// destination at buf_ptr() + MAX_CELLS*4.
#[no_mangle]
pub extern "C" fn box5(w: i32, h: i32) -> i32 {
    let w = w as usize; let h = h as usize;
    if w == 0 || h == 0 || w * h > MAX_CELLS { return 0; }
    let base = unsafe { BUF.0.as_mut_ptr() };
    let src = base as *const f32;
    let dst = unsafe { base.add(MAX_CELLS * 4) } as *mut f32;
    let mut j = 0usize;
    while j < h {
        let v0 = if j >= 2 { j - 2 } else { 0 };
        let v1 = if j + 2 < h { j + 2 } else { h - 1 };
        let mut i = 0usize;
        while i < w {
            let u0 = if i >= 2 { i - 2 } else { 0 };
            let u1 = if i + 2 < w { i + 2 } else { w - 1 };
            let mut v = 0.0f64;
            let mut b = v0;
            while b <= v1 {
                let mut a = u0;
                while a <= u1 {
                    v += unsafe { core::ptr::read_unaligned(src.add(b * w + a)) } as f64;
                    a += 1;
                }
                b += 1;
            }
            unsafe { core::ptr::write_unaligned(dst.add(j * w + i), v as f32) };
            i += 1;
        }
        j += 1;
    }
    1
}

#[inline(always)]
fn hash_u32(x: u32, y: u32, s: u32) -> u32 {
    let mut h = x.wrapping_mul(374761393).wrapping_add(y.wrapping_mul(668265263)).wrapping_add((s + 1).wrapping_mul(1442695041));
    h = (h ^ (h >> 13)).wrapping_mul(1274126177);
    h ^= h >> 16;
    h
}

#[inline(always)]
fn noise2(x: f64, y: f64, seed: f64) -> f64 {
    let xi = x as i32;
    let yi = y as i32;
    let xf = x - xi as f64;
    let yf = y - yi as f64;
    let s = seed as i32 as u32;
    let a = hash_u32(xi as u32, yi as u32, s) as f64 / 4294967296.0;
    let b = hash_u32((xi + 1) as u32, yi as u32, s) as f64 / 4294967296.0;
    let c = hash_u32(xi as u32, (yi + 1) as u32, s) as f64 / 4294967296.0;
    let d = hash_u32((xi + 1) as u32, (yi + 1) as u32, s) as f64 / 4294967296.0;
    let u = xf * xf * (3.0 - 2.0 * xf);
    let v = yf * yf * (3.0 - 2.0 * yf);
    a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}

/// Ground hill texture identical to GroundGL.syncHill. Inputs in BUF:
/// lu[0..n] (u8 land-use), region[n..2n] (u8), palette[2n..2n+18] (3 hill + 3 sand RGB),
/// sandRegion[2n+32..2n+288] (u8 flags). Output RGBA at 2n+320. Returns 1 if any cover >= 0.3.
#[no_mangle]
pub extern "C" fn hill_tex(w: i32, h: i32) -> i32 {
    let w = w as usize; let h = h as usize;
    if w == 0 || h == 0 { return 0; }
    let n = w * h;
    if n > (MAX_CELLS * 8 - 320) / 6 { return 0; }
    let base = unsafe { BUF.0.as_mut_ptr() };
    let out_off = 2 * n + 320;
    let mut any = 0i32;
    let mut j = 0usize;
    while j < h {
        let v0 = if j > 0 { j - 1 } else { 0 };
        let v1 = if j + 1 < h { j + 1 } else { h - 1 };
        let mut i = 0usize;
        while i < w {
            let u0 = if i > 0 { i - 1 } else { 0 };
            let u1 = if i + 1 < w { i + 1 } else { w - 1 };
            let mut s = 0.0f64;
            let mut v = v0;
            while v <= v1 {
                let mut u = u0;
                while u <= u1 {
                    let is_hill = unsafe { *base.add(v * w + u) == 8 } as i32;
                    let weight = if u != i && v != j { 0.5 } else { 1.0 };
                    s += is_hill as f64 * weight;
                    u += 1;
                }
                v += 1;
            }
            let center = unsafe { *base.add(j * w + i) == 8 } as i32;
            let cover = (s + center as f64 * 2.0) / 9.0;
            let pal_off = if unsafe { *base.add(2 * n + 32 + *base.add(n + j * w + i) as usize) } != 0 { 2 * n + 9 } else { 2 * n };
            let t = noise2(i as f64 * 0.18, j as f64 * 0.18, 5.0) * 2.0;
            let mut k = t as i32;
            if k > 1 { k = 1; }
            let f = t - k as f64;
            let a = unsafe { base.add(pal_off + k as usize * 3) };
            let b = unsafe { base.add(pal_off + (k as usize + 1) * 3) };
            let o = out_off + (j * w + i) * 4;
            unsafe {
                *base.add(o) = (*a as f64 + ((*b as i32 - *a as i32) as f64) * f) as u8;
                *base.add(o + 1) = (*a.add(1) as f64 + ((*b.add(1) as i32 - *a.add(1) as i32) as f64) * f) as u8;
                *base.add(o + 2) = (*a.add(2) as f64 + ((*b.add(2) as i32 - *a.add(2) as i32) as f64) * f) as u8;
            }
            if cover < 0.3 {
                unsafe { *base.add(o + 3) = 0; }
            } else {
                let mut a255 = (cover - 0.3) / 0.45;
                if a255 < 0.0 { a255 = 0.0; } else if a255 > 1.0 { a255 = 1.0; }
                unsafe { *base.add(o + 3) = (255.0 * a255 + 0.5) as u8; }
                any = 1;
            }
            i += 1;
        }
        j += 1;
    }
    any
}
