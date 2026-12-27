//! 真实空间分桶索引与范围查询内核（Rust -> WebAssembly）。
//!
//! 对应 js/geo.js 的 Geo.buckets 与 Geo.query：把带外包框的要素（街道、铁路、
//! 道路、线路区段、公园、车辆等）按 tile 边长分桶，查询矩形覆盖的桶并返回
//! 去重后的要素序号。渲染每一帧都会按可视范围查询街道、道路与轨道，城市
//! 生成与选点也会查询路网和绿地，因此这里的构建与查询都是游戏热路径。
//!
//! 与 JS 版保持完全一致的语义：
//!   * 外包框转桶号使用 floor(coord / tile)，并夹在 [0, TW-1] / [0, TH-1]；
//!   * 一个要素覆盖的桶按 j 从 j0 到 j1、i 从 i0 到 i1 依次写入；
//!   * 每个桶内的要素序号按输入顺序递增（稳定），查询按行优先扫桶，
//!     同一要素第一次出现时输出；
//!   * 使用 u32 标记数组代替 JS Set，避免每帧分配大量哈希表节点。
//!
//! 多个桶集合同时存在（Geo.streetBk、city.roadWayBk、车辆桶、线路桶等），
//! 因此固定 16 个槽位轮换，并用“代号 + 槽位”组成 u32 句柄；旧桶被轮换覆盖
//! 后查询返回 -1，JS 侧仍保留一份 offsets/ids 作为兜底，不会影响游戏运行。

use std::cell::RefCell;

const SLOT_COUNT: usize = 16;
const SLOT_MASK: u32 = (SLOT_COUNT as u32) - 1;
const MAX_CELLS: usize = 4_000_000;
const MAX_ITEMS: usize = 2_000_000;

#[derive(Clone, Copy, Default)]
struct BBox {
    x0: f64,
    y0: f64,
    x1: f64,
    y1: f64,
}

struct Bucket {
    tw: usize,
    th: usize,
    tile: f64,
    offsets: Vec<u32>,
    ids: Vec<u32>,
    seen: Vec<u32>,
    stamp: u32,
}

struct Slot {
    generation: u32,
    bucket: Option<Bucket>,
}

struct Scratch {
    bbox: Vec<f64>,
    out: Vec<u32>,
}

impl Scratch {
    const fn new() -> Self {
        Self {
            bbox: Vec::new(),
            out: Vec::new(),
        }
    }
}

thread_local! {
    static SLOTS: RefCell<Vec<Slot>> = const {
        RefCell::new(Vec::new())
    };
    static SCRATCH: RefCell<Scratch> = const {
        RefCell::new(Scratch::new())
    };
    static NEXT_SLOT: RefCell<usize> = const {
        RefCell::new(0)
    };
    static NEXT_GEN: RefCell<u32> = const {
        RefCell::new(1)
    };
}

#[inline]
fn clamp_cell(v: f64, max: usize) -> usize {
    // 与 JS U.clamp(Math.floor(v), 0, max) 一致。f64 转 i64 在 Rust 中饱和，
    // 超出地图范围的脏外包框也会落在首尾桶内，而不是越界访问。
    if !v.is_finite() || v <= 0.0 {
        return 0;
    }
    let iv = v.floor();
    if iv >= max as f64 {
        max
    } else {
        iv as usize
    }
}

#[inline]
fn decode(handle: u32) -> Option<(usize, u32)> {
    if handle == 0 {
        return None;
    }
    let slot = (handle & SLOT_MASK) as usize;
    let generation = handle >> 4;
    if slot >= SLOT_COUNT || generation == 0 {
        return None;
    }
    Some((slot, generation))
}

impl Bucket {
    fn build(n: usize, tile: f64, w: f64, h: f64, coords: &[f64]) -> Option<Bucket> {
        if n == 0 || n > MAX_ITEMS || !tile.is_finite() || tile <= 0.0 {
            return None;
        }
        if !w.is_finite() || !h.is_finite() || w <= 0.0 || h <= 0.0 {
            return None;
        }
        let twf = (w / tile).ceil();
        let thf = (h / tile).ceil();
        if !twf.is_finite() || !thf.is_finite() || twf < 1.0 || thf < 1.0 {
            return None;
        }
        if twf > MAX_CELLS as f64 || thf > MAX_CELLS as f64 {
            return None;
        }
        let tw = twf as usize;
        let th = thf as usize;
        let cells = tw.checked_mul(th)?;
        if cells == 0 || cells > MAX_CELLS {
            return None;
        }
        if coords.len() < n.checked_mul(4)? {
            return None;
        }

        // 第一遍：统计每个桶内的要素数。与 JS 版一样逐要素、逐桶遍历，
        // 不改变任何索引推导，只把结果写进紧凑的 u32 计数数组。
        let mut counts = vec![0u32; cells];
        for item in 0..n {
            let base = item * 4;
            let bb = BBox {
                x0: coords[base],
                y0: coords[base + 1],
                x1: coords[base + 2],
                y1: coords[base + 3],
            };
            if !bb.x0.is_finite() || !bb.y0.is_finite() || !bb.x1.is_finite() || !bb.y1.is_finite() {
                // JS 版对 NaN 会得到 NaN 桶号，query 永远查不到它；这里保持
                // 同样效果，交给夹取逻辑会错误落入 (0,0) 桶，因此直接跳过。
                continue;
            }
            let i0 = clamp_cell(bb.x0 / tile, tw - 1);
            let i1 = clamp_cell(bb.x1 / tile, tw - 1);
            let j0 = clamp_cell(bb.y0 / tile, th - 1);
            let j1 = clamp_cell(bb.y1 / tile, th - 1);
            for j in j0..=j1 {
                let row = j * tw;
                for i in i0..=i1 {
                    let cell = row + i;
                    // 极端密集输入时计数溢出没有实际意义；直接放弃 Rust 路径，
                    // 由 JS 原版兜底，保证不会静默生成错误索引。
                    let next = counts[cell].checked_add(1)?;
                    counts[cell] = next;
                }
            }
        }

        // 前缀和：offsets[c] 为桶 c 在 ids 中的起点，offsets[cells] 为总数。
        let mut offsets = vec![0u32; cells + 1];
        let mut total: u64 = 0;
        for c in 0..cells {
            offsets[c] = total as u32;
            total += counts[c] as u64;
            if total > u32::MAX as u64 {
                return None;
            }
        }
        offsets[cells] = total as u32;

        // 第二遍：按要素输入顺序填充。每个桶内先放输入靠前的要素，保证
        // 查询顺序与 JS 数组版完全一致，避免地图渲染次序出现细微变化。
        let mut cursor = offsets[..cells].to_vec();
        let mut ids = vec![0u32; total as usize];
        for item in 0..n {
            let base = item * 4;
            let x0 = coords[base];
            let y0 = coords[base + 1];
            let x1 = coords[base + 2];
            let y1 = coords[base + 3];
            if !x0.is_finite() || !y0.is_finite() || !x1.is_finite() || !y1.is_finite() {
                continue;
            }
            let i0 = clamp_cell(x0 / tile, tw - 1);
            let i1 = clamp_cell(x1 / tile, tw - 1);
            let j0 = clamp_cell(y0 / tile, th - 1);
            let j1 = clamp_cell(y1 / tile, th - 1);
            for j in j0..=j1 {
                let row = j * tw;
                for i in i0..=i1 {
                    let cell = row + i;
                    let at = cursor[cell] as usize;
                    if at >= ids.len() {
                        return None;
                    }
                    ids[at] = item as u32;
                    cursor[cell] += 1;
                }
            }
        }

        Some(Bucket {
            tw,
            th,
            tile,
            offsets,
            ids,
            seen: vec![0u32; n],
            stamp: 0,
        })
    }

    fn query(&mut self, x0: f64, y0: f64, x1: f64, y1: f64, out: &mut Vec<u32>) -> usize {
        out.clear();
        if self.tw == 0 || self.th == 0 || self.ids.is_empty() {
            return 0;
        }
        if !x0.is_finite() || !y0.is_finite() || !x1.is_finite() || !y1.is_finite() {
            return 0;
        }
        let i0 = clamp_cell(x0 / self.tile, self.tw - 1);
        let i1 = clamp_cell(x1 / self.tile, self.tw - 1);
        let j0 = clamp_cell(y0 / self.tile, self.th - 1);
        let j1 = clamp_cell(y1 / self.tile, self.th - 1);

        // 递增时间戳代替清空 seen；回绕时再整体清零一次，常见场景下
        // 每次查询只需写被访问到的要素标记。
        self.stamp = self.stamp.wrapping_add(1);
        if self.stamp == 0 {
            self.seen.fill(0);
            self.stamp = 1;
        }
        let stamp = self.stamp;
        for j in j0..=j1 {
            let row = j * self.tw;
            for i in i0..=i1 {
                let cell = row + i;
                let start = self.offsets[cell] as usize;
                let end = self.offsets[cell + 1] as usize;
                for pos in start..end {
                    let id = self.ids[pos];
                    let idx = id as usize;
                    if idx >= self.seen.len() {
                        continue;
                    }
                    if self.seen[idx] != stamp {
                        self.seen[idx] = stamp;
                        out.push(id);
                    }
                }
            }
        }
        out.len()
    }
}

#[no_mangle]
pub extern "C" fn stage_ptr(n: usize) -> usize {
    // 只扩容不缩短，连续调用构建时避免反复分配；JS 拿指针后写 n*4 个 f64。
    SCRATCH.with(|s| {
        let mut s = s.borrow_mut();
        let need = match n.checked_mul(4) {
            Some(v) => v,
            None => return 0,
        };
        if need > s.bbox.len() {
            s.bbox.resize(need, 0.0);
        }
        s.bbox.as_mut_ptr() as usize
    })
}

#[no_mangle]
pub extern "C" fn build(n: usize, tile: f64, w: f64, h: f64) -> u32 {
    // 直接借用暂存区，不再复制一份外包框；JS 侧写完 stage_ptr 后立即调用 build，
    // 期间没有其他 wasm 调用，借用不会失效。
    let bucket = SCRATCH.with(|s| {
        let s = s.borrow();
        Bucket::build(n, tile, w, h, &s.bbox)
    });
    let Some(bucket) = bucket else {
        return 0;
    };

    SLOTS.with(|slots| {
        let mut slots = slots.borrow_mut();
        if slots.len() < SLOT_COUNT {
            slots.resize_with(SLOT_COUNT, || Slot {
                generation: 0,
                bucket: None,
            });
        }
        let slot = NEXT_SLOT.with(|n| {
            let mut n = n.borrow_mut();
            let cur = *n % SLOT_COUNT;
            *n = (*n + 1) % SLOT_COUNT;
            cur
        });
        let gen = NEXT_GEN.with(|g| {
            let mut g = g.borrow_mut();
            let cur = *g;
            *g = if *g == u32::MAX { 1 } else { *g + 1 };
            cur
        });
        slots[slot] = Slot {
            generation: gen,
            bucket: Some(bucket),
        };
        (gen << 4) | (slot as u32)
    })
}

#[no_mangle]
pub extern "C" fn bucket_tw(handle: u32) -> i32 {
    with_bucket(handle, |b| b.tw as i32).unwrap_or(0)
}

#[no_mangle]
pub extern "C" fn bucket_th(handle: u32) -> i32 {
    with_bucket(handle, |b| b.th as i32).unwrap_or(0)
}

#[no_mangle]
pub extern "C" fn bucket_offsets_ptr(handle: u32) -> usize {
    with_bucket(handle, |b| b.offsets.as_ptr() as usize).unwrap_or(0)
}

#[no_mangle]
pub extern "C" fn bucket_offsets_len(handle: u32) -> usize {
    with_bucket(handle, |b| b.offsets.len()).unwrap_or(0)
}

#[no_mangle]
pub extern "C" fn bucket_ids_ptr(handle: u32) -> usize {
    with_bucket(handle, |b| b.ids.as_ptr() as usize).unwrap_or(0)
}

#[no_mangle]
pub extern "C" fn bucket_ids_len(handle: u32) -> usize {
    with_bucket(handle, |b| b.ids.len()).unwrap_or(0)
}

fn with_bucket<T>(handle: u32, f: impl FnOnce(&Bucket) -> T) -> Option<T> {
    let (slot, generation) = decode(handle)?;
    SLOTS.with(|slots| {
        let slots = slots.borrow();
        let entry = slots.get(slot)?;
        if entry.generation != generation {
            return None;
        }
        entry.bucket.as_ref().map(f)
    })
}

#[no_mangle]
pub extern "C" fn query(handle: u32, x0: f64, y0: f64, x1: f64, y1: f64) -> i32 {
    let Some((slot, generation)) = decode(handle) else {
        return -1;
    };
    let mut out_result: Option<usize> = None;
    SLOTS.with(|slots| {
        let mut slots = slots.borrow_mut();
        let Some(entry) = slots.get_mut(slot) else {
            return;
        };
        if entry.generation != generation {
            return;
        }
        let Some(bucket) = entry.bucket.as_mut() else {
            return;
        };
        SCRATCH.with(|s| {
            let mut s = s.borrow_mut();
            let mut out = std::mem::take(&mut s.out);
            let count = bucket.query(x0, y0, x1, y1, &mut out);
            s.out = out;
            out_result = Some(count);
        });
    });
    match out_result {
        Some(n) if n <= i32::MAX as usize => n as i32,
        _ => -1,
    }
}

#[no_mangle]
pub extern "C" fn query_out_ptr() -> usize {
    SCRATCH.with(|s| s.borrow().out.as_ptr() as usize)
}