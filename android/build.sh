#!/bin/bash
# Сборка приложения Alibaba без Gradle: aapt2 → javac → d8 → zipalign → apksigner.
# Нужны Android SDK (platforms;android-36, build-tools;36.0.0) и ключ подписи (не хранится в репозитории).
set -e
cd "$(dirname "$0")"
SDK=${ANDROID_HOME:-/home/claude/android-sdk}; BT=$SDK/build-tools/36.0.0; AJ=$SDK/platforms/android-36/android.jar
KS=${ALIBABA_KS:-/home/claude/android-keys/alibaba.jks}; KP=$(cat "${ALIBABA_KP:-/home/claude/android-keys/pass.txt}")
VC=${VC:-4}; VN=${VN:-1.3}
rm -rf build && mkdir -p build/gen build/classes
"$BT/aapt2" compile --dir res -o build/res.zip
"$BT/aapt2" link -I "$AJ" --manifest AndroidManifest.xml -o build/base.apk --java build/gen build/res.zip \
  --min-sdk-version 24 --target-sdk-version 34 --version-code "$VC" --version-name "$VN"
javac -nowarn -source 8 -target 8 -bootclasspath "$AJ" -d build/classes $(find src build/gen -name '*.java') 2>&1 | grep -v "JAVA_TOOL_OPTIONS\|warning: \[options\]\|^[0-9] warning" || true
"$BT/d8" --release --min-api 24 --lib "$AJ" --output build $(find build/classes -name '*.class')
cp build/base.apk build/unsigned.apk && (cd build && zip -q unsigned.apk classes.dex)
"$BT/zipalign" -f -p 4 build/unsigned.apk build/aligned.apk
mkdir -p ../app
"$BT/apksigner" sign --ks "$KS" --ks-pass "pass:$KP" --out ../app/Alibaba.apk build/aligned.apk
"$BT/apksigner" verify --print-certs ../app/Alibaba.apk | head -2
rm -f ../app/Alibaba.apk.idsig
ls -la ../app/Alibaba.apk
