#!/bin/bash
# Builds, then publishes a GitHub release that the app's updater picks up.
# Usage: QALAMI_KEY_PASS=... ./release.sh "ما الجديد في هذي النسخة"
set -e
cd "$(dirname "$0")"
NOTES="${1:-تحسينات وإصلاحات.}"
./build.sh
CODE=$(sed -n 's/.*android:versionCode="\([0-9]*\)".*/\1/p' AndroidManifest.xml)
NAME=$(sed -n 's/.*android:versionName="\([^"]*\)".*/\1/p' AndroidManifest.xml)
SHA=$(sha256sum Qalami.apk | cut -d' ' -f1)
mkdir -p build/release && mv Qalami.apk build/release/Qalami.apk
python3 -c 'import json,sys;print(json.dumps({"versionCode":int(sys.argv[1]),"versionName":sys.argv[2],"sha256":sys.argv[3],"notes":sys.argv[4]},ensure_ascii=False))' "$CODE" "$NAME" "$SHA" "$NOTES" > build/release/version.json
REPO=nawafz2011-blip/qalmi
if gh api "repos/$REPO/releases/tags/v$CODE" >/dev/null 2>&1; then echo "v$CODE already released: bump versionCode first"; exit 1; fi
ID=$(gh api "repos/$REPO/releases" -f tag_name="v$CODE" -f target_commitish=main -f name="قلمي $NAME" -f body="$NOTES" --jq .id)
for f in Qalami.apk version.json; do
  gh api -X POST "https://uploads.github.com/repos/$REPO/releases/$ID/assets?name=$f" -H "Content-Type: application/octet-stream" --input "build/release/$f" --jq .browser_download_url
done
echo "Released v$CODE ($NAME)"
