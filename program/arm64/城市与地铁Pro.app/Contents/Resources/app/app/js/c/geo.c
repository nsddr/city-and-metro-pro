// 地图岸线/公园轮廓平滑（C -> WebAssembly）。
// 对应 js/geo.js 的 Geo.smoothRing：把栅格描边产生的 1/R 直角台阶切成斜边，
// 拉普拉斯平滑三遍后做闭合 Douglas-Peucker 简化，只用于画面显示（Geo.view）。
// 输入/输出通过静态缓冲区与 JS 交换；点数过大或无需处理时返回 0，由 JS 原版兜底。
typedef unsigned char uint8_t;

#define MAX_N 32768
#define MAX_M (MAX_N * 2 + 8)
#define WASM_EXPORT(name) __attribute__((export_name(name)))

static float geo_in[MAX_N * 2];
static double mx[MAX_M], my[MAX_M], qx[MAX_M], qy[MAX_M];
static float geo_out[MAX_N * 2 + 2];
static uint8_t fixed_pt[MAX_M], keep_pt[MAX_M];
static double ax[MAX_N];
static int dp_stack[MAX_M + 8][2];

WASM_EXPORT("geo_in_ptr")
float *geo_in_ptr(void) { return geo_in; }

WASM_EXPORT("geo_out_ptr")
float *geo_out_ptr(void) { return geo_out; }

static double abs_d(double v) { return v < 0 ? -v : v; }
static double hyp(double x, double y) { return __builtin_sqrt(x * x + y * y); }

static double clamp_d(double v, double a, double b) { return v < a ? a : (v > b ? b : v); }

// 原地堆排序，对应 JS 的数值升序排序。
static void sort_ax(int len) {
  for (int start = len / 2 - 1; start >= 0; start--) {
    int root = start;
    while (root * 2 + 1 < len) {
      int child = root * 2 + 1;
      if (child + 1 < len && ax[child] < ax[child + 1]) child++;
      if (ax[root] < ax[child]) {
        double t = ax[root]; ax[root] = ax[child]; ax[child] = t;
        root = child;
      } else break;
    }
  }
  for (int end = len - 1; end > 0; end--) {
    double t = ax[0]; ax[0] = ax[end]; ax[end] = t;
    int root = 0;
    while (root * 2 + 1 < end) {
      int child = root * 2 + 1;
      if (child + 1 < end && ax[child] < ax[child + 1]) child++;
      if (ax[root] < ax[child]) { double v = ax[root]; ax[root] = ax[child]; ax[child] = v; root = child; }
      else break;
    }
  }
}

static int put_pt(double x, double y, int m) {
  if (m && abs_d(mx[m - 1] - x) < 1e-6 && abs_d(my[m - 1] - y) < 1e-6) return m;
  mx[m] = x; my[m] = y;
  return m + 1;
}

// 返回输出点数（>=3 有效）；0 表示保持原环（点数过少/过大、无台阶或退化）。
WASM_EXPORT("geo_smooth_ring")
int geo_smooth_ring(int n, int outer) {
  if (n < 8 || n > MAX_N) return 0;
  int st = 0, axlen = 0;
  for (int i = 0; i < n; i++) {
    int a = (i + n - 1) % n, c = (i + 1) % n;
    double x = geo_in[2 * i], y = geo_in[2 * i + 1];
    double ux = x - geo_in[2 * a], uy = y - geo_in[2 * a + 1];
    double vx = geo_in[2 * c] - x, vy = geo_in[2 * c + 1] - y;
    double lu = abs_d(ux) + abs_d(uy), lv = abs_d(vx) + abs_d(vy);
    int axU = (ux == 0 || uy == 0), axV = (vx == 0 || vy == 0);
    if (axU && lu <= 0.3) ax[axlen++] = lu;
    if (axU && axV && lu <= 0.3 && lv <= 0.3 && ux * vx + uy * vy == 0) st++;
  }
  if (st < n * 0.12 || !axlen) return 0;
  sort_ax(axlen);
  double step = ax[axlen >> 1] > (1.0 / 64.0) ? ax[axlen >> 1] : (1.0 / 64.0);
  double shortd = step * 2.5 > 0.3 ? step * 2.5 : 0.3;

  int m = 0;
  for (int i = 0; i < n; i++) {
    int j = (i + 1) % n;
    double x0 = geo_in[2 * i], y0 = geo_in[2 * i + 1];
    double x1 = geo_in[2 * j], y1 = geo_in[2 * j + 1];
    if ((x0 == x1 || y0 == y1) && abs_d(x1 - x0) + abs_d(y1 - y0) <= shortd) m = put_pt((x0 + x1) / 2, (y0 + y1) / 2, m);
    else { m = put_pt(x0, y0, m); m = put_pt(x1, y1, m); }
    if (m >= MAX_M - 2) return 0;
  }
  int k = m;
  if (k < 4) return 0;

  double lim = shortd * 1.2;
  for (int i = 0; i < k; i++) {
    int a = (i + k - 1) % k, c = (i + 1) % k;
    fixed_pt[i] = (hyp(mx[i] - mx[a], my[i] - my[a]) > lim || hyp(mx[c] - mx[i], my[c] - my[i]) > lim) ? 1 : 0;
  }
  for (int it = 0; it < 3; it++) {
    for (int i = 0; i < k; i++) {
      qx[i] = mx[i]; qy[i] = my[i];
      if (fixed_pt[i]) continue;
      int a = (i + k - 1) % k, c = (i + 1) % k;
      qx[i] = 0.25 * mx[a] + 0.5 * mx[i] + 0.25 * mx[c];
      qy[i] = 0.25 * my[a] + 0.5 * my[i] + 0.25 * my[c];
    }
    for (int i = 0; i < k; i++) { mx[i] = qx[i]; my[i] = qy[i]; }
  }

  double tol = clamp_d(step * 0.15, 0.01, 0.03);
  for (int i = 0; i < k; i++) keep_pt[i] = 0;
  int far = 0; double fd = -1.0;
  for (int i = 1; i < k; i++) {
    double dx = mx[i] - mx[0], dy = my[i] - my[0], d = dx * dx + dy * dy;
    if (d > fd) { fd = d; far = i; }
  }
  keep_pt[0] = 1; keep_pt[far] = 1;

  // 闭合环的 Douglas-Peucker：iterative stack，先 dp(0,far) 再 dp(far,k)。
  int sp;
  for (int pass = 0; pass < 2; pass++) {
    int i0 = pass == 0 ? 0 : far, i1 = pass == 0 ? far : k;
    sp = 0; dp_stack[sp][0] = i0; dp_stack[sp][1] = i1; sp++;
    while (sp > 0) {
      sp--; int A0 = dp_stack[sp][0], B0 = dp_stack[sp][1];
      if (B0 - A0 < 2) continue;
      int A = A0 % k, B = B0 % k;
      double axx = mx[A], ayy = my[A], dx = mx[B] - axx, dy = my[B] - ayy;
      double L = hyp(dx, dy); if (L == 0) L = 1e-9;
      int bi = -1; double bd = tol;
      for (int i = A0 + 1; i < B0; i++) {
        int I = i % k;
        double d = abs_d((mx[I] - axx) * dy - (my[I] - ayy) * dx) / L;
        if (d > bd) { bd = d; bi = i; }
      }
      if (bi >= 0) {
        keep_pt[bi % k] = 1;
        dp_stack[sp][0] = A0; dp_stack[sp][1] = bi; sp++;
        dp_stack[sp][0] = bi; dp_stack[sp][1] = B0; sp++;
        if (sp >= MAX_M) return 0;
      }
    }
  }

  int outn = 0;
  for (int i = 0; i < k; i++) if (keep_pt[i]) { geo_out[outn * 2] = (float)mx[i]; geo_out[outn * 2 + 1] = (float)my[i]; outn++; }
  if (outn < 3) return 0;

  // 对应 orient(new Float32Array(out), outer)：按 float32 绕向检查，必要时反转。
  double area = 0.0;
  for (int i = 0; i < outn; i++) {
    int j = (i + 1) % outn;
    area += (double)geo_out[2 * i] * geo_out[2 * j + 1] - (double)geo_out[2 * j] * geo_out[2 * i + 1];
  }
  int need_rev = !(((area > 0) == (outer != 0)) || area == 0);
  if (need_rev) {
    for (int i = 0; i < outn / 2; i++) {
      int j = outn - 1 - i;
      float x = geo_out[2 * i], y = geo_out[2 * i + 1];
      geo_out[2 * i] = geo_out[2 * j]; geo_out[2 * i + 1] = geo_out[2 * j + 1];
      geo_out[2 * j] = x; geo_out[2 * j + 1] = y;
    }
  }
  return outn;
}