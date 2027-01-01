// 主菜单“打开仓库”按钮的点击防抖逻辑（C -> WebAssembly）。
// 只负责判断这一次点击是否应该打开新标签页，仓库地址本身由页面脚本提供，不存进 Wasm。
static unsigned int last_tick = 0;

__attribute__((export_name("repo_click")))
int repo_click(unsigned int now_ms, unsigned int cooldown_ms) {
  if (last_tick != 0 && (now_ms - last_tick) < cooldown_ms) return 0;
  last_tick = now_ms;
  return 1;
}