#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
node build.mjs
gradle --no-daemon :android:assembleRelease
cp android/build/outputs/apk/release/android-release-unsigned.apk WitchManga.apk
tools="${ANDROID_HOME}/build-tools/35.0.0"
badging="$("$tools/aapt2" dump badging WitchManga.apk)"
if grep -q 'application-debuggable' <<< "$badging"; then
  echo "No se permite distribuir un APK depurable." >&2
  exit 1
fi
"$tools/zipalign" -c -P 16 4 WitchManga.apk
# The production signing key stays outside GitHub and outside the repository.
if [[ -n ${WR_KEY:-} ]]; then
  [[ -s "$WR_KEY" && -n ${WR_PASS:-} ]] || exit 1
  "$tools/apksigner" sign --ks "$WR_KEY" --ks-pass env:WR_PASS --ks-key-alias witchmanga --out WitchManga-signed.apk WitchManga.apk
  "$tools/apksigner" verify --verbose WitchManga-signed.apk
fi
