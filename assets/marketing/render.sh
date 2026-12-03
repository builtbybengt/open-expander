#!/usr/bin/env bash
# Re-renders the marketing PNGs from the HTML sources in ./src using headless Chromium.
set -euo pipefail
cd "$(dirname "$0")"
# Any Chromium works; chrome-headless-shell (e.g. from `npx playwright install chromium-headless-shell`)
# gives exact viewport sizes. Override with CHROME=/path/to/binary.
CHROME="${CHROME:-$(ls -d "$HOME"/Library/Caches/ms-playwright/chromium_headless_shell-*/chrome-headless-shell-*/chrome-headless-shell 2>/dev/null | tail -1)}"
render() { # name width height
  "$CHROME" --disable-gpu --hide-scrollbars --force-device-scale-factor="${SCALE:-1}" \
    --virtual-time-budget=4000 --window-size="$2,$3" --screenshot="$PWD/$1.png" "file://$PWD/src/$1.html" 2>/dev/null
  echo "rendered $1.png ($2x$3)"
}
render hero 1600 800
render social-preview 1280 640
render how-it-works 1600 500
render works-everywhere 1600 500
render free-forever 1600 600
render store-promo-small 440 280
render store-promo-marquee 1400 560
