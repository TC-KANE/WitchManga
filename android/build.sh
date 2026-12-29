#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
node build.mjs
gradle --no-daemon :android:assembleDebug
cp android/build/outputs/apk/debug/android-debug.apk WitchManga.apk
"${ANDROID_HOME}/build-tools/35.0.0/apksigner" verify --verbose WitchManga.apk
