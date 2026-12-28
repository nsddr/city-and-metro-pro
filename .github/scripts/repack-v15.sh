#!/usr/bin/env bash
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
cd "$GITHUB_WORKSPACE"

echo '== [1/8] Add platform apps item to V1.5 announcement and docs =='
python3 - <<'PY'
from pathlib import Path
p = Path('js/news.js'); s = p.read_text()
old = '      "新增莫斯科（社区版地图）"\n'
new = '      "新增莫斯科（社区版地图）",\n      "新增 Android、Windows、macOS 程序"\n'
assert old in s and '新增 Android、Windows、macOS 程序' not in s
p.write_text(s.replace(old, new, 1))
p = Path('README.md'); s = p.read_text(); old = '- 新增莫斯科（社区版地图）\n'
assert old in s and '新增 Android、Windows、macOS 程序' not in s
p.write_text(s.replace(old, old + '- 新增 Android、Windows、macOS 程序\n', 1))
p = Path('README.en.md'); s = p.read_text(); old = '- Added Moscow (community map)\n'
assert old in s and 'Added Android, Windows and macOS apps' not in s
p.write_text(s.replace(old, old + '- Added Android, Windows and macOS apps\n', 1))
p = Path('README.zh-TW.md'); s = p.read_text(); old = '- 新增莫斯科（社區版地圖）\n'
assert old in s and '新增 Android、Windows、macOS 程式' not in s
p.write_text(s.replace(old, old + '- 新增 Android、Windows、macOS 程式\n', 1))
p = Path('js/locales/en.js'); s = p.read_text()
old = '  "新增莫斯科（社区版地图）": "Moscow added (community map)",\n'
assert old in s and '新增 Android、Windows、macOS 程序' not in s
p.write_text(s.replace(old, old + '  "新增 Android、Windows、macOS 程序": "Added Android, Windows and macOS apps",\n', 1))
PY
git config user.name 'github-actions[bot]'
git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
git add -A
if git diff --cached --quiet; then echo 'no announcement changes'; else
  git commit -m '公告：V1.5 新增 Android、Windows、macOS 程序'
  git push origin HEAD:main
fi

echo '== [2/8] Fetch existing platform branch sources and build web game =='
git fetch --depth 1 origin +refs/heads/windows:refs/remotes/origin/windows +refs/heads/macos:refs/remotes/origin/macos +refs/heads/android:refs/remotes/origin/android
rm -rf /tmp/repack && mkdir -p /tmp/repack/electron/build /tmp/readmes
git show origin/windows:source/main.js > /tmp/repack/electron/main.js
git show origin/windows:source/package.json > /tmp/repack/electron/package.json
git show origin/windows:source/package-lock.json > /tmp/repack/electron/package-lock.json
git show origin/windows:source/build/icon.ico > /tmp/repack/electron/build/icon.ico
git show origin/macos:source/build/icon.icns > /tmp/repack/electron/build/icon.icns
git show origin/windows:README.md > /tmp/readmes/windows.md
git show origin/macos:README.md > /tmp/readmes/macos.md
git show origin/android:README.md > /tmp/readmes/android.md
node scripts/build.mjs
git add -A
if git diff --cached --quiet; then echo 'no metadata changes'; else
  git commit -m 'chore: 重新构建 V1.5 公告与元数据'
  git push origin HEAD:main
fi

echo '== [3/8] Install packaging tools =='
(sudo apt-get update -qq && sudo apt-get install -y -qq zip wine64) || true

echo '== [4/8] Package Windows and macOS Electron builds =='
cp -a dist /tmp/repack/electron/app
cd /tmp/repack/electron
npm ci --no-audit --no-fund
npx electron-packager . "城市与地铁Pro" --platform=win32 --arch=x64 --out=/tmp/out-win --overwrite --icon=build/icon.ico --app-version=1.5.0 --asar=false --prune=true
npx electron-packager . "城市与地铁Pro" --platform=darwin --arch=arm64 --out=/tmp/out-mac --overwrite --icon=build/icon.icns --app-version=1.5.0 --asar=false --prune=true
npx electron-packager . "城市与地铁Pro" --platform=darwin --arch=x64 --out=/tmp/out-mac --overwrite --icon=build/icon.icns --app-version=1.5.0 --asar=false --prune=true
mkdir -p /tmp/release
(cd /tmp/out-win && zip -qry "/tmp/release/城市与地铁Pro-v1.5.0-win32-x64.zip" "城市与地铁Pro-win32-x64")
(cd /tmp/out-mac && zip -qry "/tmp/release/城市与地铁Pro-v1.5.0-macos-arm64.zip" "城市与地铁Pro-darwin-arm64")
(cd /tmp/out-mac && zip -qry "/tmp/release/城市与地铁Pro-v1.5.0-macos-x64.zip" "城市与地铁Pro-darwin-x64")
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
  "version": "1.5.0",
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
s = re.sub(r'versionCode \d+', 'versionCode 10500', s)
s = re.sub(r'versionName "[^"]+"', 'versionName "1.5.0"', s)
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
cp app/build/outputs/apk/release/app-release.apk "/tmp/release/城市与地铁Pro-v1.5.0-android.apk"
ls -lh /tmp/release

echo '== [6/8] Stage Android, Windows and macOS branches =='
cd "$GITHUB_WORKSPACE"
rm -rf /tmp/stage-android /tmp/stage-windows /tmp/stage-macos
mkdir -p /tmp/stage-android/source /tmp/stage-windows/source/build /tmp/stage-windows/release /tmp/stage-macos/source/build /tmp/stage-macos/release
cp "/tmp/release/城市与地铁Pro-v1.5.0-android.apk" /tmp/stage-android/
cp /tmp/readmes/android.md /tmp/stage-android/README.md
rsync -a --exclude='node_modules' --exclude='build' --exclude='.gradle' --exclude='keystore' --exclude='keystore.properties' --exclude='local.properties' --exclude='android/app/src/main/assets/public' --exclude='www' /tmp/android-src/ /tmp/stage-android/source/
cp /tmp/repack/electron/main.js /tmp/stage-windows/source/
cp /tmp/repack/electron/package.json /tmp/stage-windows/source/
cp /tmp/repack/electron/package-lock.json /tmp/stage-windows/source/
cp /tmp/repack/electron/build/icon.ico /tmp/stage-windows/source/build/
cp /tmp/readmes/windows.md /tmp/stage-windows/README.md
cd /tmp/stage-windows/release
split -b 94371840 -d -a 2 "/tmp/release/城市与地铁Pro-v1.5.0-win32-x64.zip" "城市与地铁Pro-v1.5.0-win32-x64.zip.part-"
cat > rejoin.sh <<'EOF'
#!/bin/sh
set -e
cat 城市与地铁Pro-v1.5.0-win32-x64.zip.part-* > 城市与地铁Pro-v1.5.0-win32-x64.zip
EOF
cat > rejoin.ps1 <<'EOF'
$parts = Get-ChildItem -Path . -Filter "城市与地铁Pro-v1.5.0-win32-x64.zip.part-*" | Sort-Object Name
$out = [System.IO.File]::Create((Join-Path (Get-Location) "城市与地铁Pro-v1.5.0-win32-x64.zip"))
foreach ($p in $parts) { $b = [System.IO.File]::ReadAllBytes($p.FullName); $out.Write($b, 0, $b.Length) }
$out.Close()
EOF
sha256sum * > SHA256SUMS.txt
cp /tmp/repack/electron/main.js /tmp/stage-macos/source/
cp /tmp/repack/electron/package.json /tmp/stage-macos/source/
cp /tmp/repack/electron/package-lock.json /tmp/stage-macos/source/
cp /tmp/repack/electron/build/icon.icns /tmp/stage-macos/source/build/
cp /tmp/readmes/macos.md /tmp/stage-macos/README.md
cd /tmp/stage-macos/release
split -b 94371840 -d -a 2 "/tmp/release/城市与地铁Pro-v1.5.0-macos-arm64.zip" "城市与地铁Pro-v1.5.0-macos-arm64.zip.part-"
split -b 94371840 -d -a 2 "/tmp/release/城市与地铁Pro-v1.5.0-macos-x64.zip" "城市与地铁Pro-v1.5.0-macos-x64.zip.part-"
cat > rejoin-arm64.sh <<'EOF'
#!/bin/sh
set -e
cat 城市与地铁Pro-v1.5.0-macos-arm64.zip.part-* > 城市与地铁Pro-v1.5.0-macos-arm64.zip
EOF
cat > rejoin-x64.sh <<'EOF'
#!/bin/sh
set -e
cat 城市与地铁Pro-v1.5.0-macos-x64.zip.part-* > 城市与地铁Pro-v1.5.0-macos-x64.zip
EOF
sha256sum * > SHA256SUMS.txt

echo '== [7/8] Push Android, Windows and macOS branches =='
URL="https://x-access-token:${GITHUB_TOKEN}@github.com/${GITHUB_REPOSITORY}.git"
for name in android windows macos; do
  rm -rf "/tmp/branch-$name" && mkdir -p "/tmp/branch-$name" && cd "/tmp/branch-$name"
  git init -q
  git checkout --orphan "$name"
  rsync -a "/tmp/stage-$name/" ./
  git add -A
  git -c user.name='github-actions[bot]' -c user.email='github-actions[bot]@users.noreply.github.com' commit -q -m "V1.5.0 $name 版源码与产物（含程序公告更新）"
  git remote add origin "$URL"
  git push --force origin "HEAD:refs/heads/$name"
done

echo '== [8/8] Publish gh-pages, refresh release and trigger deploy =='
cd "$GITHUB_WORKSPACE"
rm -rf /tmp/gh-pages && cp -a dist /tmp/gh-pages && cd /tmp/gh-pages
touch .nojekyll
git init -b gh-pages
git config user.name 'github-actions[bot]'
git config user.email 'github-actions[bot]@users.noreply.github.com'
git add -A
git commit -q -m 'Deploy V1.5（补充程序公告）'
git remote add origin "https://x-access-token:${GITHUB_TOKEN}@github.com/${GITHUB_REPOSITORY}.git"
git push --force origin gh-pages
cd "$GITHUB_WORKSPACE"
mkdir -p /tmp/release-assets
cp "/tmp/release/城市与地铁Pro-v1.5.0-android.apk" /tmp/release-assets/
cp "/tmp/release/城市与地铁Pro-v1.5.0-win32-x64.zip" /tmp/release-assets/
cp "/tmp/release/城市与地铁Pro-v1.5.0-macos-arm64.zip" /tmp/release-assets/
cp "/tmp/release/城市与地铁Pro-v1.5.0-macos-x64.zip" /tmp/release-assets/
(cd /tmp/release-assets && sha256sum * > SHA256SUMS.txt)
gh release upload v1.5.0 /tmp/release-assets/* --clobber
gh release edit v1.5.0 --title "V1.5.0 · 修复bug、新增济南和莫斯科" --notes "V1.5.0 稳定版：修复公告红点按秒记录，新增济南（山东专题版地图）、莫斯科（社区版地图）、Android、Windows、macOS 程序。提供 Android APK、Windows x64 多文件 exe+DLL、macOS arm64/x64 App；对应源码与产物分别在 android、windows、macos 分支。"
gh workflow run deploy.yml --ref main || true
echo 'ALL DONE'
