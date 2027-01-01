# 城市与地铁Pro · Windows 版（V1.7.0）

本分支直接保存 Windows 版 Electron 程序目录（exe + DLL + resources + locales），同时提供 32 位与 64 位版本。网页版源码在 `main` 分支；完整安装包在 Releases 页面（v1.7.0）。

## 最低支持版本

| 版本 | 最低支持系统 | 适用架构 |
| --- | --- | --- |
| 64 位版 `program/x64/` | **Windows 7 SP1 及以上** | x64（64 位 Windows） |
| 32 位版 `program/ia32/` | **Windows 7 SP1 及以上** | ia32（32 位 Windows，也可在 64 位 Windows 的 WOW64 环境运行） |

- 本版使用 Electron 22.3.27（最后一个支持 Windows 7/8/8.1 与 32 位 Windows 的 Electron 版本，Chromium 108）。
- Windows 7 若未安装 SHA-2 代码签名支持更新，建议先安装微软 KB4474419 更新。

## 直接运行

- 64 位 Windows：进入 `program/x64/城市与地铁Pro/`，双击 `城市与地铁Pro.exe` 启动。
- 32 位 Windows：进入 `program/ia32/城市与地铁Pro/`，双击 `城市与地铁Pro.exe` 启动。
- `城市与地铁Pro.exe` 需要同目录下的 `*.dll`、`resources/`、`locales/` 一起使用，请勿单独移动 exe。
- 免安装版，未做商业签名；SmartScreen 提示时选择“更多信息 → 仍要运行”。
- 体积较大的 `城市与地铁Pro.exe` 通过 Git LFS 存储；在网页上点击下载按钮即可获取完整文件，命令行可用 `git lfs pull`。
- 校验值见 `SHA256SUMS.txt`。

## 目录

- `program/x64/城市与地铁Pro/`：64 位 Windows 可直接运行的程序目录（exe + DLL）。
- `program/ia32/城市与地铁Pro/`：32 位 Windows 可直接运行的程序目录（exe + DLL）。
- `source/`：Electron 22.3.27 桌面壳源码（`main.js`、`package.json`、`package-lock.json`、`build/icon.ico`）。构建时把 `main` 分支的 `dist` 复制为 `source/app`。
- `release/`：无（完整 zip 在 Releases）。
