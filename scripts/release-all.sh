#!/usr/bin/env bash
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
cd "$GITHUB_WORKSPACE"

DESKTOP_VERSION="1.7.0"
ELECTRON_VERSION="22.3.27"
PACKAGER_VERSION="18.3.6"
ANDROID_CAPACITOR_VERSION="2.5.0"

echo '== [1/8] Build web release =='
node scripts/build-release.mjs
git config user.name 'github-actions[bot]'
git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
git add -A
if git diff --cached --quiet; then echo 'no source changes to commit'; else
  git commit -m '同步最新源码、文档与网页构建'
  git push origin HEAD:main
fi

echo '== [2/8] Fetch existing platform branch shell sources =='
git fetch --depth 1 origin +refs/heads/windows:refs/remotes/origin/windows +refs/heads/macos:refs/remotes/origin/macos +refs/heads/android:refs/remotes/origin/android
rm -rf /tmp/repack /tmp/out-win /tmp/out-mac /tmp/release /tmp/readmes && mkdir -p /tmp/repack/electron/build /tmp/readmes
git show origin/windows:source/main.js > /tmp/repack/electron/main.js
git show origin/windows:source/build/icon.ico > /tmp/repack/electron/build/icon.ico
git show origin/macos:source/build/icon.icns > /tmp/repack/electron/build/icon.icns
cat > /tmp/repack/electron/package.json <<JSON
{
  "name": "city-and-metro-pro",
  "productName": "城市与地铁Pro",
  "version": "${DESKTOP_VERSION}",
  "description": "城市与地铁Pro 桌面版（Windows / macOS 共用 Electron ${ELECTRON_VERSION} 源码，兼容 Windows 7 与 32 位系统）",
  "main": "main.js",
  "private": true,
  "license": "SEE LICENSE IN THIRD_PARTY_NOTICES.txt",
  "devDependencies": {
    "@electron/packager": "${PACKAGER_VERSION}",
    "electron": "${ELECTRON_VERSION}"
  },
  "author": "nsddr"
}
JSON

echo '== [3/8] Install packaging tools =='
(sudo apt-get update -qq && sudo apt-get install -y -qq zip git-lfs) || true
git lfs version >/dev/null 2>&1 || true
git lfs install --skip-repo || true

echo '== [4/8] Package Windows (x64 + ia32) and macOS (arm64 + x64) Electron 22 builds =='
cp -a dist /tmp/repack/electron/app
cd /tmp/repack/electron
npm install --no-audit --no-fund
npx electron-packager . "城市与地铁Pro" --platform=win32 --arch=x64 --out=/tmp/out-win --overwrite --icon=build/icon.ico --app-version="$DESKTOP_VERSION" --asar=false --prune=true
npx electron-packager . "城市与地铁Pro" --platform=win32 --arch=ia32 --out=/tmp/out-win --overwrite --icon=build/icon.ico --app-version="$DESKTOP_VERSION" --asar=false --prune=true
npx electron-packager . "城市与地铁Pro" --platform=darwin --arch=arm64 --out=/tmp/out-mac --overwrite --icon=build/icon.icns --app-version="$DESKTOP_VERSION" --asar=false --prune=true
npx electron-packager . "城市与地铁Pro" --platform=darwin --arch=x64 --out=/tmp/out-mac --overwrite --icon=build/icon.icns --app-version="$DESKTOP_VERSION" --asar=false --prune=true
mkdir -p /tmp/release
(cd /tmp/out-win && zip -qry "/tmp/release/城市与地铁Pro-v${DESKTOP_VERSION}-win32-x64.zip" "城市与地铁Pro-win32-x64")
(cd /tmp/out-win && zip -qry "/tmp/release/城市与地铁Pro-v${DESKTOP_VERSION}-win32-ia32.zip" "城市与地铁Pro-win32-ia32")
(cd /tmp/out-mac && zip -qry "/tmp/release/城市与地铁Pro-v${DESKTOP_VERSION}-macos-arm64.zip" "城市与地铁Pro-darwin-arm64")
(cd /tmp/out-mac && zip -qry "/tmp/release/城市与地铁Pro-v${DESKTOP_VERSION}-macos-x64.zip" "城市与地铁Pro-darwin-x64")
ls -lh /tmp/release

echo '== [5/8] Build Android release APK (Android 5.0 / API 21, Capacitor 2) =='
cd "$GITHUB_WORKSPACE"
export ANDROID_HOME="${ANDROID_HOME:-/usr/local/lib/android/sdk}"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
if [ -x "$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" ]; then
  yes | "$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" --sdk_root="$ANDROID_HOME" --licenses >/dev/null 2>&1 || true
  yes | "$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" --sdk_root="$ANDROID_HOME" "platforms;android-29" "build-tools;29.0.3" "platform-tools" >/dev/null 2>&1 || true
fi
rm -rf /tmp/android-src && mkdir -p /tmp/android-src/www
cp -a dist/. /tmp/android-src/www/
cd /tmp/android-src
cat > package.json <<JSON
{
  "name": "city-and-metro-pro-android",
  "version": "${DESKTOP_VERSION}",
  "private": true,
  "description": "城市与地铁Pro 安卓版（Capacitor ${ANDROID_CAPACITOR_VERSION} WebView 打包源码，最低 Android 5.0 / API 21）",
  "scripts": { "sync": "cap sync android", "apk": "cd android && ./gradlew assembleRelease" },
  "dependencies": { "@capacitor/android": "${ANDROID_CAPACITOR_VERSION}", "@capacitor/core": "${ANDROID_CAPACITOR_VERSION}" },
  "devDependencies": { "@capacitor/cli": "${ANDROID_CAPACITOR_VERSION}" }
}
JSON
cat > capacitor.config.json <<'JSON'
{
  "appId": "com.nsddr.citymetro",
  "appName": "城市与地铁Pro",
  "webDir": "www"
}
JSON
npm install --no-audit --no-fund
npx cap add android
python3 - <<'PY'
import re, pathlib
# Capacitor 2 依赖的 Cordova framework 7.0.0 原在 jcenter，已下线；加入可用的 Maven 镜像。
p = pathlib.Path('android/build.gradle')
s = p.read_text()
s = s.replace("google()\n        jcenter()", "google()\n        maven { url 'https://maven.aliyun.com/repository/public' }\n        jcenter()")
p.write_text(s)

p = pathlib.Path('android/app/build.gradle')
s = p.read_text()
props = """def keystoreProperties = new Properties()
def keystorePropertiesFile = rootProject.file('keystore.properties')
if (keystorePropertiesFile.exists()) {
    keystoreProperties.load(new FileInputStream(keystorePropertiesFile))
}

android {
"""
if 'keystoreProperties' not in s:
    s = s.replace('android {', props, 1)
s = re.sub(r'versionCode \d+', 'versionCode 10700', s)
s = re.sub(r'versionName "[^"]+"', 'versionName "1.7.0"', s)
if 'signingConfigs' not in s:
    sign = """    signingConfigs {
        release {
            if (keystorePropertiesFile.exists()) {
                storeFile rootProject.file(keystoreProperties['storeFile'])
                storePassword keystoreProperties['storePassword']
                keyAlias keystoreProperties['keyAlias']
                keyPassword keystoreProperties['keyPassword']
            }
        }
    }
    buildTypes {
"""
    s = s.replace('    buildTypes {\n', sign, 1)
if 'signingConfig signingConfigs.release' not in s:
    s = re.sub(r'(buildTypes \{\s*release \{\s*minifyEnabled false)', r'\1\n            signingConfig signingConfigs.release', s, count=1)
p.write_text(s)
PY
mkdir -p android/keystore
keytool -genkeypair -keystore android/keystore/citymetro-release.jks -alias citymetro -keyalg RSA -keysize 2048 -validity 10000 -storepass "$KS_PASS" -keypass "$KS_PASS" -dname "CN=City and Metro Pro, OU=Community, O=nsddr, L=Nanchang, ST=Jiangxi, C=CN"
cat > android/keystore.properties <<EOF
storeFile=keystore/citymetro-release.jks
storePassword=${KS_PASS}
keyAlias=citymetro
keyPassword=${KS_PASS}
EOF
cd android
chmod +x gradlew
./gradlew assembleRelease --no-daemon
mkdir -p /tmp/release
cp app/build/outputs/apk/release/app-release.apk "/tmp/release/城市与地铁Pro-v${DESKTOP_VERSION}-android.apk"
ls -lh /tmp/release

echo '== [6/8] Stage Android, Windows and macOS branches =='
cd "$GITHUB_WORKSPACE"
rm -rf /tmp/stage-android /tmp/stage-windows /tmp/stage-macos
mkdir -p /tmp/stage-android/source /tmp/stage-windows/source/build /tmp/stage-windows/program/x64/城市与地铁Pro /tmp/stage-windows/program/ia32/城市与地铁Pro /tmp/stage-macos/source/build /tmp/stage-macos/program/arm64 /tmp/stage-macos/program/x64
cat > /tmp/readmes/android.md <<'EOF'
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
EOF
cat > /tmp/readmes/windows.md <<'EOF'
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
EOF
cat > /tmp/readmes/macos.md <<'EOF'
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
EOF
cp "/tmp/release/城市与地铁Pro-v${DESKTOP_VERSION}-android.apk" /tmp/stage-android/
cp /tmp/readmes/android.md /tmp/stage-android/README.md
rsync -a --exclude='node_modules' --exclude='build' --exclude='.gradle' --exclude='keystore' --exclude='keystore.properties' --exclude='local.properties' --exclude='android/app/src/main/assets/public' --exclude='www' /tmp/android-src/ /tmp/stage-android/source/
(cd /tmp/stage-android && sha256sum *.apk > SHA256SUMS.txt)

cp /tmp/repack/electron/main.js /tmp/stage-windows/source/
cp /tmp/repack/electron/package.json /tmp/stage-windows/source/
cp /tmp/repack/electron/package-lock.json /tmp/stage-windows/source/
cp /tmp/repack/electron/build/icon.ico /tmp/stage-windows/source/build/
cp /tmp/readmes/windows.md /tmp/stage-windows/README.md
rsync -a "/tmp/out-win/城市与地铁Pro-win32-x64/" "/tmp/stage-windows/program/x64/城市与地铁Pro/"
rsync -a "/tmp/out-win/城市与地铁Pro-win32-ia32/" "/tmp/stage-windows/program/ia32/城市与地铁Pro/"
(cd /tmp/stage-windows && find program -type f -exec sha256sum {} + > SHA256SUMS.txt)

cp /tmp/repack/electron/main.js /tmp/stage-macos/source/
cp /tmp/repack/electron/package.json /tmp/stage-macos/source/
cp /tmp/repack/electron/package-lock.json /tmp/stage-macos/source/
cp /tmp/repack/electron/build/icon.icns /tmp/stage-macos/source/build/
cp /tmp/readmes/macos.md /tmp/stage-macos/README.md
rsync -a "/tmp/out-mac/城市与地铁Pro-darwin-arm64/城市与地铁Pro.app" "/tmp/stage-macos/program/arm64/"
rsync -a "/tmp/out-mac/城市与地铁Pro-darwin-x64/城市与地铁Pro.app" "/tmp/stage-macos/program/x64/"
(cd /tmp/stage-macos && find program -type f -exec sha256sum {} + > SHA256SUMS.txt)

echo '== [7/8] Push Android, Windows and macOS branches =='
URL="https://x-access-token:${GITHUB_TOKEN}@github.com/${GITHUB_REPOSITORY}.git"
for name in android windows macos; do
  rm -rf "/tmp/branch-$name" && mkdir -p "/tmp/branch-$name" && cd "/tmp/branch-$name"
  git init -q
  git checkout --orphan "$name"
  git lfs install --local >/dev/null 2>&1 || true
  rsync -a "/tmp/stage-$name/" ./
  if [ "$name" != "android" ]; then
    find . -type f -size +90M -printf '%P\n' | while IFS= read -r f; do
      git lfs track "$f" >/dev/null
    done
  fi
  git add -A
  git -c user.name='github-actions[bot]' -c user.email='github-actions[bot]@users.noreply.github.com' commit -q -m "V1.7.0 $name 版源码与产物（支持最低系统版本）"
  git remote add origin "$URL"
  git push --force origin "HEAD:refs/heads/$name"
done

echo '== [8/8] Publish gh-pages and refresh release =='
cd "$GITHUB_WORKSPACE"
rm -rf /tmp/gh-pages && cp -a dist /tmp/gh-pages && cd /tmp/gh-pages
touch .nojekyll
git init -b gh-pages
git config user.name 'github-actions[bot]'
git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
git add -A
git commit -q -m 'Deploy 最新网页版'
git remote add origin "$URL"
git push --force origin gh-pages
cd "$GITHUB_WORKSPACE"
rm -rf /tmp/release-assets && mkdir -p /tmp/release-assets
cp "/tmp/release/城市与地铁Pro-v${DESKTOP_VERSION}-android.apk" /tmp/release-assets/
cp "/tmp/release/城市与地铁Pro-v${DESKTOP_VERSION}-win32-x64.zip" /tmp/release-assets/
cp "/tmp/release/城市与地铁Pro-v${DESKTOP_VERSION}-win32-ia32.zip" /tmp/release-assets/
cp "/tmp/release/城市与地铁Pro-v${DESKTOP_VERSION}-macos-arm64.zip" /tmp/release-assets/
cp "/tmp/release/城市与地铁Pro-v${DESKTOP_VERSION}-macos-x64.zip" /tmp/release-assets/
(cd /tmp/release-assets && sha256sum * > SHA256SUMS.txt)
NOTES="V1.7：同步原版V3.8。V1.6：优化游戏、同步原版V3.7。
最低支持版本：Windows 7 SP1 及以上（32/64 位）；macOS 10.13 High Sierra 及以上（Intel）/ macOS 11 Big Sur 及以上（Apple Silicon）；Android 5.0（API 21）及以上。"
if ! gh release view v1.7.0 >/dev/null 2>&1; then
  gh release create v1.7.0 --target main --title "城市与地铁Pro V1.7.0" --notes "$NOTES" || true
else
  gh release edit v1.7.0 --title "城市与地铁Pro V1.7.0" --notes "$NOTES" || true
fi
gh release upload v1.7.0 /tmp/release-assets/* --clobber || true
echo 'ALL DONE'
