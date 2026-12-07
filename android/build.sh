#!/bin/bash
set -e
SDK=${ANDROID_HOME:-$HOME/android-sdk}; BT=$SDK/build-tools/35.0.0; JAR=$SDK/platforms/android-35/android.jar
rm -rf build && mkdir -p build/res build/classes build/dex
$BT/aapt2 compile --dir res -o build/res.zip
$BT/aapt2 link -o build/base.apk -I $JAR --manifest AndroidManifest.xml -A assets --java build/gen build/res.zip --min-sdk-version 24 --target-sdk-version 34
javac -source 11 -target 11 -encoding UTF-8 -classpath $JAR -d build/classes build/gen/com/qalami/app/R.java src/com/qalami/app/*.java 2>&1 | grep -v "^warning\|bootstrap" || true
$BT/d8 --release --min-api 24 --lib $JAR --output build/dex build/classes/com/qalami/app/*.class
cp build/base.apk build/unsigned.apk && (cd build/dex && zip -q ../unsigned.apk classes.dex)
$BT/zipalign -f -p 4 build/unsigned.apk build/aligned.apk
# Signing: the key lives encrypted in signing/. QALAMI_KEY_PASS unlocks it and signs with it.
[ -n "$QALAMI_KEY_PASS" ] || { echo "Set QALAMI_KEY_PASS (the signing password)"; exit 1; }
if [ ! -f qalami.keystore ]; then
  openssl enc -d -aes-256-cbc -pbkdf2 -iter 300000 -in signing/qalami.keystore.enc -out qalami.keystore -pass env:QALAMI_KEY_PASS
fi
$BT/apksigner sign --ks qalami.keystore --ks-pass env:QALAMI_KEY_PASS --key-pass env:QALAMI_KEY_PASS --out Qalami.apk build/aligned.apk
rm -f Qalami.apk.idsig
$BT/apksigner verify Qalami.apk && ls -la Qalami.apk
