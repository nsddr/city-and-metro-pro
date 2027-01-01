# 城市与地铁Pro · 安卓版（V1.7.0）

本分支保存安卓版打包源码与已构建的签名 APK；网页版源码在 `main` 分支。

## 最低支持版本

- **Android 5.0（API 21）及以上**（已写入 APK 的 `minSdkVersion = 21`）。
- 游戏在系统 WebView 中运行；Android 5.0/5.1 等较老设备建议先把 Android System WebView 更新到较新版本。
- 本项目使用 Capacitor 2.5.0 构建（compileSdk/targetSdk 29，versionCode 10700 / versionName 1.7.0）。

## 直接安装

- `城市与地铁Pro-v1.7.0-android.apk`：V1.7.0 正式版，支持 Android 5.0 及以上。
- 校验值见 `SHA256SUMS.txt`。安装时如提示“未知来源”，允许浏览器或文件管理器安装即可。
- 本次 APK 使用构建流程生成的发布密钥签名。以后重新打包升级时请使用同一签名密钥，否则需要先卸载旧版。

## 目录

- `source/`：Capacitor 2.5.0 安卓工程源码（`android/`、`package.json`、`capacitor.config.json`）。

## 从源码重新打包

环境：Node.js 20+、JDK 11、Android SDK Platform 29、Build-Tools 29.0.3（Gradle 5.6.4）。先在 `main` 分支运行 `node scripts/build.mjs`，把 `dist` 复制为 `source/www`，再在 `source` 目录执行 `npx cap sync android` 和 `cd android && ./gradlew assembleRelease`。
