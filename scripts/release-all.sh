#!/usr/bin/env bash
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
cd "$GITHUB_WORKSPACE"

echo '== [1/8] Build web release =='
node scripts/build-release.mjs
git config user.name 'github-actions[bot]'
git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
git add -A
if git diff --cached --quiet; then echo 'no source changes to commit'; else
  git commit -m '同步最新源码、文档与网页构建'
  git push origin HEAD:main
fi

echo '== [2/8] Fetch existing platform branch sources =='
git fetch --depth 1 origin +refs/heads/windows:refs/remotes/origin/windows +refs/heads/macos:refs/remotes/origin/macos +refs/heads/android:refs/remotes/origin/android
rm -rf /tmp/repack && mkdir -p /tmp/repack/electron/build /tmp/readmes
git show origin/windows:source/main.js > /tmp/repack/electron/main.js
git show origin/windows:source/package.json > /tmp/repack/electron/package.json
git show origin/windows:source/package-lock.json > /tmp/repack/electron/package-lock.json
git show origin/windows:source/build/icon.ico > /tmp/repack/electron/build/icon.ico
git show origin/macos:source/build/icon.icns > /tmp/repack/electron/build/icon.icns

echo '== [3/8] Install packaging tools =='
(sudo apt-get update -qq && sudo apt-get install -y -qq zip git-lfs) || true
git lfs version >/dev/null 2>&1 || true
git lfs install --skip-repo || true

echo '== [4/8] Package Windows and macOS Electron builds =='
cp -a dist /tmp/repack/electron/app
cd /tmp/repack/electron
npm ci --no-audit --no-fund
npx electron-packager . "城市与地铁Pro" --platform=win32 --arch=x64 --out=/tmp/out-win --overwrite --icon=build/icon.ico --app-version=1.7.0 --asar=false --prune=true
npx electron-packager . "城市与地铁Pro" --platform=darwin --arch=arm64 --out=/tmp/out-mac --overwrite --icon=build/icon.icns --app-version=1.7.0 --asar=false --prune=true
npx electron-packager . "城市与地铁Pro" --platform=darwin --arch=x64 --out=/tmp/out-mac --overwrite --icon=build/icon.icns --app-version=1.7.0 --asar=false --prune=true
mkdir -p /tmp/release
(cd /tmp/out-win && zip -qry "/tmp/release/城市与地铁Pro-v1.7.0-win32-x64.zip" "城市与地铁Pro-win32-x64")
(cd /tmp/out-mac && zip -qry "/tmp/release/城市与地铁Pro-v1.7.0-macos-arm64.zip" "城市与地铁Pro-darwin-arm64")
(cd /tmp/out-mac && zip -qry "/tmp/release/城市与地铁Pro-v1.7.0-macos-x64.zip" "城市与地铁Pro-darwin-x64")
ls -lh /tmp/release

echo '== [5/8] Build Android release APK with Capacitor =='
cd "$GITHUB_WORKSPACE"
export ANDROID_HOME="${ANDROID_HOME:-/usr/local/lib/android/sdk}"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
if [ -x "$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" ]; then
  yes | "$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" --licenses >/dev/null 2>&1 || true
  yes | "$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" "platforms;android-34" "build-tools;34.0.0" >/dev/null 2>&1 || true
fi
rm -rf /tmp/android-src && mkdir -p /tmp/android-src/www
cp -a dist/. /tmp/android-src/www/
cd /tmp/android-src
cat > package.json <<'JSON'
{
  "name": "city-and-metro-pro-android",
  "version": "1.7.0",
  "private": true,
  "description": "城市与地铁Pro 安卓版（Capacitor 6 WebView 打包源码）",
  "scripts": { "sync": "cap sync android", "apk": "cd android && ./gradlew assembleRelease" },
  "dependencies": { "@capacitor/android": "6.2.4", "@capacitor/core": "6.2.4" },
  "devDependencies": { "@capacitor/cli": "6.2.4" }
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
cp app/build/outputs/apk/release/app-release.apk "/tmp/release/城市与地铁Pro-v1.7.0-android.apk"
ls -lh /tmp/release

echo '== [6/8] Stage Android, Windows and macOS branches =='
cd "$GITHUB_WORKSPACE"
rm -rf /tmp/stage-android /tmp/stage-windows /tmp/stage-macos
mkdir -p /tmp/stage-android/source /tmp/stage-windows/source/build /tmp/stage-windows/program /tmp/stage-macos/source/build /tmp/stage-macos/program/arm64 /tmp/stage-macos/program/x64
cat > /tmp/readmes/android.md <<'EOF'
# 城市与地铁Pro · 安卓版（V1.7.0）

本分支保存安卓版打包源码与已构建的签名 APK；网页版源码在 `main` 分支。

## 直接安装

- `城市与地铁Pro-v1.7.0-android.apk`：V1.7.0 正式版（versionCode 10700 / versionName 1.7.0）。
- 校验值见 `SHA256SUMS.txt`。安装时如提示“未知来源”，允许浏览器或文件管理器安装即可；要求 Android 5.1（API 22）及以上。
- 本次 APK 使用构建流程生成的发布密钥签名。以后重新打包升级时请使用同一签名密钥，否则需要先卸载旧版。

## 目录

- `source/`：Capacitor 6.2.4 安卓工程源码（`android/`、`package.json`、`capacitor.config.json`）。

## 从源码重新打包

环境：Node.js 20+、JDK 17、Android SDK Platform 34、Build-Tools 34.0.0。先在 `main` 分支运行 `node scripts/build.mjs`，把 `dist` 复制为 `source/www`，再执行 `npx cap sync android` 和 `cd android && ./gradlew assembleRelease`。
EOF
cat > /tmp/readmes/windows.md <<'EOF'
# 城市与地铁Pro · Windows 版（V1.7.0）

本分支直接保存 Windows 版 Electron 程序目录（exe + DLL + resources + locales）。网页版源码在 `main` 分支；完整安装包在 Releases 页面（v1.7.0）。

## 直接运行

进入 `program/城市与地铁Pro/`，双击 `城市与地铁Pro.exe` 启动。

- `城市与地铁Pro.exe` 需要同目录下的 `*.dll`、`resources/`、`locales/` 一起使用，请勿单独移动 exe。
- 免安装版，系统要求 Windows 10/11 x64；未做商业签名，SmartScreen 提示时选择“更多信息 → 仍要运行”。
- 体积较大的 `城市与地铁Pro.exe` 通过 Git LFS 存储；在网页上点击下载按钮即可获取完整文件，命令行可用 `git lfs pull`。
- 校验值见 `SHA256SUMS.txt`。

## 目录

- `program/城市与地铁Pro/`：可直接运行的程序目录（exe + DLL）。
- `source/`：Electron 桌面壳源码（`main.js`、`package.json`、`package-lock.json`、`build/icon.ico`）。构建时把 `main` 分支的 `dist` 复制为 `source/app`。
- `release/`：无（完整 zip 在 Releases）。
EOF
cat > /tmp/readmes/macos.md <<'EOF'
# 城市与地铁Pro · macOS 版（V1.7.0）

本分支直接保存 macOS App 程序目录（`.app`，Apple Silicon 与 Intel 各一份）。网页版源码在 `main` 分支；完整安装包在 Releases 页面（v1.7.0）。

## 直接运行

- Apple Silicon：打开 `program/arm64/城市与地铁Pro.app`。
- Intel：打开 `program/x64/城市与地铁Pro.app`。
- 首次打开若提示“无法验证开发者”：右键 App → 打开，或执行 `xattr -dr com.apple.quarantine "城市与地铁Pro.app"`。
- 系统要求 macOS 11 及以上；未使用 Apple Developer ID 签名/公证。
- 体积较大的 Electron Framework 通过 Git LFS 存储；在网页上点击下载按钮即可获取完整文件，命令行可用 `git lfs pull`。
- 校验值见 `SHA256SUMS.txt`。

## 目录

- `program/arm64/城市与地铁Pro.app`：Apple Silicon 程序。
- `program/x64/城市与地铁Pro.app`：Intel 程序。
- `source/`：Electron 桌面壳源码（`main.js`、`package.json`、`package-lock.json`、`build/icon.icns`）。构建时把 `main` 分支的 `dist` 复制为 `source/app`。
EOF
cp "/tmp/release/城市与地铁Pro-v1.7.0-android.apk" /tmp/stage-android/
cp /tmp/readmes/android.md /tmp/stage-android/README.md
rsync -a --exclude='node_modules' --exclude='build' --exclude='.gradle' --exclude='keystore' --exclude='keystore.properties' --exclude='local.properties' --exclude='android/app/src/main/assets/public' --exclude='www' /tmp/android-src/ /tmp/stage-android/source/
(cd /tmp/stage-android && sha256sum *.apk > SHA256SUMS.txt)

cp /tmp/repack/electron/main.js /tmp/stage-windows/source/
cp /tmp/repack/electron/package.json /tmp/stage-windows/source/
cp /tmp/repack/electron/package-lock.json /tmp/stage-windows/source/
cp /tmp/repack/electron/build/icon.ico /tmp/stage-windows/source/build/
cp /tmp/readmes/windows.md /tmp/stage-windows/README.md
rsync -a "/tmp/out-win/城市与地铁Pro-win32-x64/" "/tmp/stage-windows/program/城市与地铁Pro/"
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
  git -c user.name='github-actions[bot]' -c user.email='github-actions[bot]@users.noreply.github.com' commit -q -m "V1.7.0 $name 版源码与产物（exe+DLL / APP）"
  git remote add origin "$URL"
  git push --force origin "HEAD:refs/heads/$name"
done

echo '== [8/8] Publish gh-pages and refresh release =='
cd "$GITHUB_WORKSPACE"
rm -rf /tmp/gh-pages && cp -a dist /tmp/gh-pages && cd /tmp/gh-pages
touch .nojekyll
git init -b gh-pages
git config user.name 'github-actions[bot]'
git config user.email 'github-actions[bot]@users.noreply.github.com'
git add -A
git commit -q -m 'Deploy 最新网页版'
git remote add origin "$URL"
git push --force origin gh-pages
cd "$GITHUB_WORKSPACE"
mkdir -p /tmp/release-assets
cp "/tmp/release/城市与地铁Pro-v1.7.0-android.apk" /tmp/release-assets/
cp "/tmp/release/城市与地铁Pro-v1.7.0-win32-x64.zip" /tmp/release-assets/
cp "/tmp/release/城市与地铁Pro-v1.7.0-macos-arm64.zip" /tmp/release-assets/
cp "/tmp/release/城市与地铁Pro-v1.7.0-macos-x64.zip" /tmp/release-assets/
(cd /tmp/release-assets && sha256sum * > SHA256SUMS.txt)
if ! gh release view v1.7.0 >/dev/null 2>&1; then
  gh release create v1.7.0 --target main --title "城市与地铁Pro V1.7.0" --notes "V1.7：同步原版V3.8。V1.6：优化游戏、同步原版V3.7。" || true
else
  gh release edit v1.7.0 --title "城市与地铁Pro V1.7.0" --notes "V1.7：同步原版V3.8。V1.6：优化游戏、同步原版V3.7。" || true
fi
gh release upload v1.7.0 /tmp/release-assets/* --clobber || true
echo 'ALL DONE'
