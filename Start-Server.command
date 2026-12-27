#!/bin/bash
# macOS 本地服务器启动脚本：双击即可运行（与 Windows 的 Start-Server.cmd 对应）
set -u
cd "$(dirname "$0")" || exit 1

if ! command -v node >/dev/null 2>&1; then
  echo
  echo "[错误] 未找到 Node.js。请先安装 Node.js 18 或更高版本：https://nodejs.org/"
  echo "安装完成后重新双击 Start-Server.command。"
  echo
  read -r -p "按回车键关闭..."
  exit 1
fi

node serve.mjs "$@"
status=$?
if [ "$status" -ne 0 ]; then
  echo
  read -r -p "服务器异常退出，按回车键关闭..."
fi
exit "$status"
