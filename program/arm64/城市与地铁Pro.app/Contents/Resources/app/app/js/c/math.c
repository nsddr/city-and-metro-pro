// 游戏通用数学核心（C -> WebAssembly）。
// 对应 js/util.js 里的热路径函数：哈希/噪声、线段距离、线段相交与缓动等。
// 所有函数保持 JS 版本的运算顺序与 f64 精度；Wasm 不可用时由 JS 版本兜底。
// 裸 wasm32 目标不带 stdint.h，这里直接声明 32 位整型别名。
typedef unsigned int uint32_t;
typedef int int32_t;

#define WASM_EXPORT(name) __attribute__((export_name(name)))

static double abs_d(double v) { return v < 0 ? -v : v; }

static int32_t ifloor(double x) {
  int32_t i = (int32_t)x;
  return (double)i > x ? i - 1 : i;
}

static uint32_t hash_u32(uint32_t x, uint32_t y, uint32_t s) {
  uint32_t h = x * 374761393u + y * 668265263u + (s + 1u) * 1442695041u;
  h = (h ^ (h >> 13)) * 1274126177u;
  h ^= h >> 16;
  return h;
}

// 确定性哈希随机：对应 U.hash2(x, y, s)。输入按 JS 的 |0 截断为 int32。
WASM_EXPORT("math_hash2")
double math_hash2(double x, double y, double s) {
  uint32_t h = hash_u32((uint32_t)(int32_t)x, (uint32_t)(int32_t)y, (uint32_t)(int32_t)s);
  return (double)h / 4294967296.0;
}

// 二维值噪声：对应 U.noise2(x, y, seed)。
WASM_EXPORT("math_noise2")
double math_noise2(double x, double y, double seed) {
  int32_t xi = ifloor(x), yi = ifloor(y);
  double xf = x - (double)xi, yf = y - (double)yi;
  uint32_t s = (uint32_t)(int32_t)seed;
  double a = (double)hash_u32((uint32_t)xi, (uint32_t)yi, s) / 4294967296.0;
  double b = (double)hash_u32((uint32_t)(xi + 1), (uint32_t)yi, s) / 4294967296.0;
  double c = (double)hash_u32((uint32_t)xi, (uint32_t)(yi + 1), s) / 4294967296.0;
  double d = (double)hash_u32((uint32_t)(xi + 1), (uint32_t)(yi + 1), s) / 4294967296.0;
  double u = xf * xf * (3.0 - 2.0 * xf), v = yf * yf * (3.0 - 2.0 * yf);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

// 分形叠加噪声：对应 U.fbm(x, y, seed, oct)。
WASM_EXPORT("math_fbm")
double math_fbm(double x, double y, double seed, int32_t oct) {
  if (oct <= 0) oct = 3;
  double s = 0.0, amp = 0.5, f = 1.0, n = 0.0;
  for (int32_t i = 0; i < oct; i++) {
    s += amp * math_noise2(x * f, y * f, seed + (double)(i * 17));
    n += amp;
    amp *= 0.5;
    f *= 2.0;
  }
  return s / n;
}

WASM_EXPORT("math_clamp")
double math_clamp(double v, double a, double b) { return v < a ? a : (v > b ? b : v); }

WASM_EXPORT("math_lerp")
double math_lerp(double a, double b, double t) { return a + (b - a) * t; }

WASM_EXPORT("math_smooth")
double math_smooth(double t) {
  t = math_clamp(t, 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}

WASM_EXPORT("math_ease_in_out")
double math_ease_in_out(double t) {
  t = math_clamp(t, 0.0, 1.0);
  if (t < 0.5) return 4.0 * t * t * t;
  double u = -2.0 * t + 2.0;
  return 1.0 - (u * u * u) / 2.0;
}

WASM_EXPORT("math_dist")
double math_dist(double ax, double ay, double bx, double by) {
  double dx = bx - ax, dy = by - ay;
  return __builtin_sqrt(dx * dx + dy * dy);
}

static double last_seg_t = 0.0;

// 点到线段距离：对应 U.distToSeg(px, py, ax, ay, bx, by)，参数 t 存入 last_seg_t。
WASM_EXPORT("math_dist_to_seg")
double math_dist_to_seg(double px, double py, double ax, double ay, double bx, double by) {
  double dx = bx - ax, dy = by - ay;
  double l2 = dx * dx + dy * dy;
  double t = l2 > 0.0 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0.0;
  t = t < 0.0 ? 0.0 : (t > 1.0 ? 1.0 : t);
  last_seg_t = t;
  double qx = ax + dx * t - px, qy = ay + dy * t - py;
  return __builtin_sqrt(qx * qx + qy * qy);
}

WASM_EXPORT("math_dist_to_seg_t")
double math_dist_to_seg_t(void) { return last_seg_t; }

// 两线段相交判断：对应 U.segIntersect(ax, ay, bx, by, cx, cy, dx, dy)。
WASM_EXPORT("math_seg_intersect")
int32_t math_seg_intersect(double ax, double ay, double bx, double by,
                           double cx, double cy, double dx, double dy) {
  double d1x = bx - ax, d1y = by - ay, d2x = dx - cx, d2y = dy - cy;
  double den = d1x * d2y - d1y * d2x;
  if (abs_d(den) < 1e-12) return 0;
  double t = ((cx - ax) * d2y - (cy - ay) * d2x) / den;
  double u = ((cx - ax) * d1y - (cy - ay) * d1x) / den;
  return (t >= 0.0 && t <= 1.0 && u >= 0.0 && u <= 1.0) ? 1 : 0;
}