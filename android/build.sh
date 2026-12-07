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
[ -f qalami.keystore ] || keytool -genkeypair -keystore qalami.keystore -storepass qalami123 -keypass qalami123 -alias qalami -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Qalami" >/dev/null 2>&1
$BT/apksigner sign --ks qalami.keystore --ks-pass pass:qalami123 --key-pass pass:qalami123 --out Qalami.apk build/aligned.apk
$BT/apksigner verify Qalami.apk && ls -la Qalami.apk
