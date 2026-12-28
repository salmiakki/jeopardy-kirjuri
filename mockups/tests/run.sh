#!/bin/bash
# Checks the current mockup in headless Chrome: the parts run in parallel, about 5 s in all.
# Usage: run.sh [folder with a mockup]
here="$(cd "$(dirname "$0")" && pwd)"
app="${1:-$here/../current}"
chrome="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
cp "$app"/*.* "$here/test.js" "$tmp"
sed 's#<script src="app.js"></script>#&<script src="test.js"></script>#' "$app/index.html" > "$tmp/test.html"
for part in unit wait0 wait1 wait2 auto1-13 auto14-25 later1-15; do
  perl -e 'alarm 40; exec @ARGV' "$chrome" --headless --disable-gpu --no-first-run --user-data-dir="$tmp/profile-$part" \
    --virtual-time-budget=1500 --dump-dom "file://$tmp/test.html#$part" 2>/dev/null | grep -o 'RESULT [^<]*' > "$tmp/$part.txt" &
done
wait
cat "$tmp"/*.txt
[ "$(cat "$tmp"/*.txt | grep -c ' ok |')" = 7 ] && echo "ALL OK" || { echo "FAILED"; exit 1; }
