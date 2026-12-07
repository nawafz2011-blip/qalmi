#!/bin/bash
# Builds, then puts the APK and version.json in update/ and pushes to main. The app's updater reads them from there.
# Usage: QALAMI_KEY_PASS=... ./release.sh "وش الجديد في هذي النسخة"
set -e
cd "$(dirname "$0")"
NOTES="${1:-تحسينات وإصلاحات.}"
CODE=$(sed -n 's/.*android:versionCode="\([0-9]*\)".*/\1/p' AndroidManifest.xml)
NAME=$(sed -n 's/.*android:versionName="\([^"]*\)".*/\1/p' AndroidManifest.xml)
OLD=$(python3 -c 'import json;print(json.load(open("../update/version.json"))["versionCode"])' 2>/dev/null || echo 0)
[ "$CODE" -gt "$OLD" ] || { echo "versionCode $CODE is not newer than released $OLD: bump it first"; exit 1; }
./build.sh
mkdir -p ../update && mv Qalami.apk ../update/Qalami.apk
SHA=$(sha256sum ../update/Qalami.apk | cut -d' ' -f1)
python3 -c 'import json,sys;print(json.dumps({"versionCode":int(sys.argv[1]),"versionName":sys.argv[2],"sha256":sys.argv[3],"notes":sys.argv[4]},ensure_ascii=False,indent=1))' "$CODE" "$NAME" "$SHA" "$NOTES" > ../update/version.json
cd .. && git add -A && git commit -q -m "نسخة $NAME" && git push -q origin HEAD:main
echo "Released $NAME (code $CODE)"
