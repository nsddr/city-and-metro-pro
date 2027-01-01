// 多边形扫描线光栅化与覆盖率统计（C -> WebAssembly）。
// 对应 js/geo.js 的 Geo.fill 与 Geo.coverage：
//   * Geo.fill：把水域、公园、林地、保护区、行政区等地理要素按奇偶规则
//     填入掩码，每格像素数 S 可为 1/4/8，掩码可为 Uint8Array 或 Uint16Array。
//   * Geo.coverage：把 FW x FH 的子像素掩码按 S x S 合并为 W x H 覆盖率。
// 这两个函数在城市生成（真实地图开局）时对整张地图的数千个多边形与百万级
// 子像素运行，是地图构建与重开地图的热路径；结果必须与原 JS 逐像素一致。
//
// 与 JS 版严格对应的地方：
//   * 边表以 (y0, y1, x0, 斜率) 双精度存储，水平边跳过，方向统一为 y 小到大；
//   * 扫描线中心 cy = y + 0.5，边在 start <= cy 时激活、end <= cy 时移除；
//   * 同一扫描线的交点 x 按双精度升序排序，奇数点对形成填充区间；
//   * 顶点像素范围：a = max(0, ceil(x_left - 0.5))，
//     b = min(FW - 1, floor(x_right - 0.5))；
//   * 掩码写入按 TypedArray 规则取模：Uint8 取低 8 位、Uint16 取低 16 位。
// 所有排序、边界与类型都走静态缓冲区，不依赖 libc / malloc，完全自包含。
typedef unsigned char uint8_t;
typedef unsigned short uint16_t;
typedef unsigned int uint32_t;

#define WASM_EXPORT(name) __attribute__((export_name(name)))

// 缓冲区上限：当前真实地图最大子像素栅格为 976 x 1216 = 1,186,816，
// 留出扩展余量；超过上限时 WASM 侧返回失败，由 JS 原版兜底。
#define MAX_MASK_CELLS 1310720
#define MAX_COV_CELLS 131072
#define MAX_SDF_CELLS 1310720
#define MAX_FILL_PTS 65536
#define MAX_RINGS 2048
#define MAX_EDGES 65536
#define MAX_XS 65536

// mask_buf 以 8 字节对齐，既能按 Uint8 读写，也能按 Uint16 直接访问。
static uint8_t mask_buf[MAX_MASK_CELLS * 2] __attribute__((aligned(8)));
static float fill_pts[MAX_FILL_PTS * 2] __attribute__((aligned(8)));
static int fill_rings[MAX_RINGS];
// 每条边 4 个 double：y_min、y_max、x_at_ymin、斜率 dx/dy。
static double edge_data[MAX_EDGES * 4] __attribute__((aligned(8)));
static int active_idx[MAX_EDGES];
static double xs_data[MAX_XS] __attribute__((aligned(8)));
static float cov_buf[MAX_COV_CELLS] __attribute__((aligned(8)));
// 有符号距离场两遍倒角距离的中间数组；输出复用 sdf_a，减少一块大缓冲。
static float sdf_a[MAX_SDF_CELLS] __attribute__((aligned(8)));
static float sdf_b[MAX_SDF_CELLS] __attribute__((aligned(8)));

WASM_EXPORT("fill_mask_ptr")
uint8_t *fill_mask_ptr(void) { return mask_buf; }

WASM_EXPORT("fill_pts_ptr")
float *fill_pts_ptr(void) { return fill_pts; }

WASM_EXPORT("fill_rings_ptr")
int *fill_rings_ptr(void) { return fill_rings; }

WASM_EXPORT("cov_out_ptr")
float *cov_out_ptr(void) { return cov_buf; }

WASM_EXPORT("sdf_out_ptr")
float *sdf_out_ptr(void) { return sdf_a; }

// 读取掩码中的第 i 个元素。mask_bytes 为 1（Uint8Array）或 2（Uint16Array）。
static unsigned int mask_get(int mask_bytes, int i) {
  if (mask_bytes == 1) return (unsigned int)mask_buf[i];
  return (unsigned int)((const uint16_t *)mask_buf)[i];
}

// 把 [from, to) 区间写入同一个值，模拟 JS 的 TypedArray.prototype.fill。
// JS 会把 Number 先转整数再按元素宽度取模；这里用 C 的无符号截断语义达到
// 相同的低 8 位 / 低 16 位结果（负值亦按补码截断，与浏览器行为一致）。
// 长区间先按 4 字节对齐，再用 32 位重复字（或双像素字）写入：水面/林地
// 扫描线经常一次填充几百个连续像素，这比逐字节写入明显更快。
static void fill_span(int mask_bytes, int from, int to, double value) {
  int i = from;
  if (mask_bytes == 1) {
    uint8_t v = (uint8_t)(int)value;
    if (to - from >= 16) {
      while (i < to && (i & 3) != 0) mask_buf[i++] = v;
      uint32_t v4 = (uint32_t)v * 0x01010101u;
      int words = (to - i) >> 2;
      uint32_t *dst = (uint32_t *)(mask_buf + i);
      for (int w = 0; w < words; w++) dst[w] = v4;
      i += words << 2;
    }
    for (; i < to; i++) mask_buf[i] = v;
  } else {
    uint16_t v = (uint16_t)(int)value;
    uint16_t *m16 = (uint16_t *)mask_buf;
    if (to - from >= 16) {
      while (i < to && (i & 1) != 0) m16[i++] = v;
      uint32_t v2 = (uint32_t)v | ((uint32_t)v << 16);
      int words = (to - i) >> 1;
      uint32_t *dst = (uint32_t *)(m16 + i);
      for (int w = 0; w < words; w++) dst[w] = v2;
      i += words << 1;
    }
    for (; i < to; i++) m16[i] = v;
  }
}

// ---------------- 边表按 y_min 升序堆排序 ----------------
// 不需要稳定排序：同一 y 的所有边都会在同一轮被加入活动表，之后只按 x 排序
// 成对填充，边在活动表中的相对顺序不影响交点集合与填充结果。
static void edge_sift(int root, int n) {
  for (;;) {
    int child = root * 2 + 1;
    if (child >= n) break;
    if (child + 1 < n && edge_data[(child + 1) * 4] > edge_data[child * 4]) child++;
    if (edge_data[root * 4] >= edge_data[child * 4]) break;
    int q;
    for (q = 0; q < 4; q++) {
      double t = edge_data[root * 4 + q];
      edge_data[root * 4 + q] = edge_data[child * 4 + q];
      edge_data[child * 4 + q] = t;
    }
    root = child;
  }
}

static void sort_edges(int n) {
  int start;
  for (start = n / 2 - 1; start >= 0; start--) edge_sift(start, n);
  for (int end = n - 1; end > 0; end--) {
    int q;
    for (q = 0; q < 4; q++) {
      double t = edge_data[q];
      edge_data[q] = edge_data[end * 4 + q];
      edge_data[end * 4 + q] = t;
    }
    edge_sift(0, end);
  }
}

// ---------------- 扫描线交点按 x 升序堆排序 ----------------
static void xs_sift(int root, int n) {
  for (;;) {
    int child = root * 2 + 1;
    if (child >= n) break;
    if (child + 1 < n && xs_data[child + 1] > xs_data[child]) child++;
    if (xs_data[root] >= xs_data[child]) break;
    double t = xs_data[root];
    xs_data[root] = xs_data[child];
    xs_data[child] = t;
    root = child;
  }
}

static void sort_xs(int n) {
  int start;
  for (start = n / 2 - 1; start >= 0; start--) xs_sift(start, n);
  for (int end = n - 1; end > 0; end--) {
    double t = xs_data[0];
    xs_data[0] = xs_data[end];
    xs_data[end] = t;
    xs_sift(0, end);
  }
}

// 根据当前暂存区里的多边形环（fill_rings / fill_pts）与 y 范围执行一次
// 奇偶扫描线填充。返回 1 表示成功，0 表示缓冲区越界（由 JS 回退原版）。
// 参数：
//   nrings     环数，每个环的点数在 fill_rings[0..nrings)；
//   fw, fh     掩码宽高（子像素）；
//   s          每格像素数（1/2/4/8，坐标缩放倍数）；
//   y0, y1     扫描线行号闭区间（JS 已按外包框与掩码范围裁剪）；
//   value      填充值（double，写入时按掩码类型截断）；
//   mask_bytes 1=Uint8Array，2=Uint16Array。
WASM_EXPORT("fill_feature")
int fill_feature(int nrings, int fw, int fh, double s, int y0, int y1,
                 double value, int mask_bytes) {
  if (nrings < 0 || nrings > MAX_RINGS || fw <= 0 || fh <= 0) return 0;
  if (mask_bytes != 1 && mask_bytes != 2) return 0;
  if ((long long)fw * (long long)fh > (long long)MAX_MASK_CELLS) return 0;
  if (y0 < 0) y0 = 0;
  if (y1 >= fh) y1 = fh - 1;
  if (y0 > y1) return 1;

  // 1. 建边表：每个环按闭合多边形处理，最后一点连回第一点。
  int ec = 0;
  int off = 0;
  for (int ri = 0; ri < nrings; ri++) {
    int n = fill_rings[ri];
    if (n < 0 || off + n > MAX_FILL_PTS) return 0;
    if (n < 3) { off += n; continue; }
    for (int k = 0; k < n; k++) {
      int j = (k + 1) % n;
      double ax = (double)fill_pts[(off + k) * 2] * s;
      double ay = (double)fill_pts[(off + k) * 2 + 1] * s;
      double bx = (double)fill_pts[(off + j) * 2] * s;
      double by = (double)fill_pts[(off + j) * 2 + 1] * s;
      if (ay == by) continue;
      if (ec >= MAX_EDGES) return 0;
      double *e = &edge_data[ec * 4];
      if (ay < by) {
        e[0] = ay;
        e[1] = by;
        e[2] = ax;
        e[3] = (bx - ax) / (by - ay);
      } else {
        e[0] = by;
        e[1] = ay;
        e[2] = bx;
        e[3] = (ax - bx) / (ay - by);
      }
      ec++;
    }
    off += n;
  }
  if (ec == 0) return 1;
  sort_edges(ec);

  // 2. 逐条扫描线维护活动边表并成对填充。
  int actn = 0;
  int ei = 0;
  for (int y = y0; y <= y1; y++) {
    double cy = (double)y + 0.5;
    while (ei < ec && edge_data[ei * 4] <= cy) {
      if (actn >= MAX_EDGES) return 0;
      active_idx[actn++] = ei;
      ei++;
    }

    // 移除在 cy 处已经结束的边；保留起点 <= cy 的活动边。
    int w = 0;
    for (int k = 0; k < actn; k++) {
      int id = active_idx[k];
      if (edge_data[id * 4 + 1] > cy) active_idx[w++] = id;
    }
    actn = w;

    // 计算交点。活动边均满足 y_min <= cy < y_max。
    int xn = 0;
    for (int k = 0; k < actn; k++) {
      int id = active_idx[k];
      double e0 = edge_data[id * 4];
      double e2 = edge_data[id * 4 + 2];
      double e3 = edge_data[id * 4 + 3];
      if (xn >= MAX_XS) return 0;
      xs_data[xn++] = e2 + (cy - e0) * e3;
    }
    if (xn < 2) continue;
    sort_xs(xn);

    int row = y * fw;
    for (int k = 0; k + 1 < xn; k += 2) {
      double xl = xs_data[k] - 0.5;
      double xr = xs_data[k + 1] - 0.5;
      double ca = __builtin_ceil(xl);
      double fb = __builtin_floor(xr);
      // NaN 不会进入 JS 的填充区间；这里显式跳过，避免未定义转换。
      if (ca != ca || fb != fb) continue;
      if (ca > (double)(fw - 1) || fb < 0.0) continue;
      int a = ca <= 0.0 ? 0 : (int)ca;
      int b = fb >= (double)(fw - 1) ? (fw - 1) : (int)fb;
      if (a <= b) fill_span(mask_bytes, row + a, row + b + 1, value);
    }
  }
  return 1;
}

// 每格覆盖率：把 FW x FH 子像素掩码每 S x S 合并成 1 个覆盖率。
// mask 位于 mask_buf，输出写入 cov_buf；返回 1 成功 / 0 参数越界。
// JS 路径为 count / (S*S) 后写入 Float32Array；这里用同样的双精度除法再
// 转 float32，保证与浏览器逐位一致。
WASM_EXPORT("fill_coverage")
int fill_coverage(int fw, int s, int w, int h, int mask_bytes) {
  if (mask_bytes != 1 && mask_bytes != 2) return 0;
  if (fw <= 0 || s <= 0 || w <= 0 || h <= 0) return 0;
  if ((long long)w * (long long)h > (long long)MAX_COV_CELLS) return 0;
  if ((long long)fw * (long long)(h * s) > (long long)MAX_MASK_CELLS) return 0;
  if ((long long)w * (long long)s > (long long)fw) return 0;
  double denom = (double)(s * s);
  for (int j = 0; j < h; j++) {
    for (int i = 0; i < w; i++) {
      int c = 0;
      for (int y = 0; y < s; y++) {
        int row = (j * s + y) * fw + i * s;
        for (int x = 0; x < s; x++) {
          if (mask_get(mask_bytes, row + x)) c++;
        }
      }
      cov_buf[j * w + i] = (float)((double)c / denom);
    }
  }
  return 1;
}

// 有符号距离场（倒角距离，单位：子像素）：
// 陆地（mask>0）为到水面的正距离，水面（mask==0）为到岸线的负距离。
// 对应 js/geo.js 的 Geo.sdf；真实地图子像素栅格 976x1216 超过手写 WAT 的
// 1,048,576 上限时由这里接手整图计算，小图仍可走 Wasm 文本模块。
// 计算顺序必须与 JS 的 Float32Array 逐次舍入一致：中间运算用 double，
// 每次写回 float 时按 IEEE 单精度舍入。
static void sdf_relax(float *d, int fw, int fh, int forward) {
  const double D1 = 1.0;
  const double D2 = 1.4142;
  if (forward) {
    for (int y = 0; y < fh; y++) {
      for (int x = 0; x < fw; x++) {
        int i = y * fw + x;
        double v = (double)d[i];
        if (x > 0) {
          double t = (double)d[i - 1] + D1;
          if (t < v) v = t;
        }
        if (y > 0) {
          double t = (double)d[i - fw] + D1;
          if (t < v) v = t;
          if (x > 0) {
            t = (double)d[i - fw - 1] + D2;
            if (t < v) v = t;
          }
          if (x < fw - 1) {
            t = (double)d[i - fw + 1] + D2;
            if (t < v) v = t;
          }
        }
        d[i] = (float)v;
      }
    }
  } else {
    for (int y = fh - 1; y >= 0; y--) {
      for (int x = fw - 1; x >= 0; x--) {
        int i = y * fw + x;
        double v = (double)d[i];
        if (x < fw - 1) {
          double t = (double)d[i + 1] + D1;
          if (t < v) v = t;
        }
        if (y < fh - 1) {
          double t = (double)d[i + fw] + D1;
          if (t < v) v = t;
          if (x < fw - 1) {
            t = (double)d[i + fw + 1] + D2;
            if (t < v) v = t;
          }
          if (x > 0) {
            t = (double)d[i + fw - 1] + D2;
            if (t < v) v = t;
          }
        }
        d[i] = (float)v;
      }
    }
  }
}

WASM_EXPORT("fill_sdf")
int fill_sdf(int fw, int fh, int mask_bytes) {
  if (mask_bytes != 1 && mask_bytes != 2) return 0;
  if (fw <= 0 || fh <= 0) return 0;
  int n = fw * fh;
  if ((long long)n > (long long)MAX_SDF_CELLS || n > MAX_MASK_CELLS) return 0;

  // 初始化：水面处 a=0、b=INF；陆地处 a=INF、b=0。
  const float INF = 1e9f;
  for (int i = 0; i < n; i++) {
    int w = mask_get(mask_bytes, i) != 0;
    sdf_a[i] = w ? 0.0f : INF;
    sdf_b[i] = w ? INF : 0.0f;
  }
  sdf_relax(sdf_a, fw, fh, 1);
  sdf_relax(sdf_a, fw, fh, 0);
  sdf_relax(sdf_b, fw, fh, 1);
  sdf_relax(sdf_b, fw, fh, 0);

  // 结果写回 sdf_a：陆地 -(到水的距离 - 0.5)，水面 +(到陆地的距离 - 0.5)。
  for (int i = 0; i < n; i++) {
    if (mask_get(mask_bytes, i) != 0) {
      sdf_a[i] = (float)(-((double)sdf_b[i] - 0.5));
    } else {
      sdf_a[i] = (float)((double)sdf_a[i] - 0.5);
    }
  }
  return 1;
}