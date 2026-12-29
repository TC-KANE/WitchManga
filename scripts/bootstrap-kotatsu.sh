#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
pin=4d1e521aef7e4d9f41c65adda5e274509e93807c
mkdir -p .upstream
if [[ ! -d .upstream/kotatsu-parsers/.git ]]; then
  git clone https://github.com/KotatsuApp/kotatsu-parsers.git .upstream/kotatsu-parsers
fi
git -C .upstream/kotatsu-parsers checkout --detach "$pin"
(cd .upstream/kotatsu-parsers && ./gradlew --no-daemon publishToMavenLocal -x test)
