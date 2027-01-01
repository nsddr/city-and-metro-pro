# 城市与地铁Pro · macOS 版（V1.7.0）

本分支直接保存 macOS App 程序目录（`.app`，Apple Silicon 与 Intel 各一份）。网页版源码在 `main` 分支；完整安装包在 Releases 页面（v1.7.0）。

## 最低支持版本

| 版本 | 最低支持系统 | 适用架构 |
| --- | --- | --- |
| Intel 版 `program/x64/` | **macOS 10.13 High Sierra 及以上** | Intel（x64） |
| Apple Silicon 版 `program/arm64/` | **macOS 11 Big Sur 及以上** | Apple Silicon（arm64） |

- 本版使用 Electron 22.3.27（Chromium 108）；App 的 `Info.plist` 中 `LSMinimumSystemVersion` 标记为 `10.13`。
- Apple Silicon 硬件本身从 macOS 11 开始支持，因此 arm64 版实际最低为 macOS 11。
- 未使用 Apple Developer ID 签名/公证。

## 直接运行

- Apple Silicon：打开 `program/arm64/城市与地铁Pro.app`。
- Intel：打开 `program/x64/城市与地铁Pro.app`。
- 首次打开若提示“无法验证开发者”：右键 App → 打开，或执行 `xattr -dr com.apple.quarantine "城市与地铁Pro.app"`。
- 体积较大的 Electron Framework 通过 Git LFS 存储；在网页上点击下载按钮即可获取完整文件，命令行可用 `git lfs pull`。
- 校验值见 `SHA256SUMS.txt`。

## 目录

- `program/arm64/城市与地铁Pro.app`：Apple Silicon 程序（macOS 11+）。
- `program/x64/城市与地铁Pro.app`：Intel 程序（macOS 10.13+）。
- `source/`：Electron 22.3.27 桌面壳源码（`main.js`、`package.json`、`package-lock.json`、`build/icon.icns`）。构建时把 `main` 分支的 `dist` 复制为 `source/app`。
