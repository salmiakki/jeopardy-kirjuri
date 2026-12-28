#!/bin/bash
# All checks: the modules in Node, the page in headless Chrome. Parts run in parallel, about 10 s.
cd "$(dirname "$0")/.." || exit 1
chrome="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
tmp="$(mktemp -d)"; port=$((20000 + RANDOM % 20000))
cp -R prototype/. "$tmp"; cp -R tests/browser "$tmp"
sed 's#<script src="app.js"></script>#&<script src="browser/fight.js"></script>#' prototype/index.html > "$tmp/fight.html"
sed 's#<script src="app.js"></script>#&<script src="browser/live.js"></script>#' prototype/index.html > "$tmp/live.html"
python3 -m http.server $port --bind 127.0.0.1 --directory "$tmp" >/dev/null 2>&1 & server=$!
trap 'kill $server; wait $server 2>/dev/null; rm -rf "$tmp"' EXIT
sleep 1
page() { perl -e 'alarm 45; exec @ARGV' "$chrome" --headless --disable-gpu --no-first-run --user-data-dir="$tmp/profile-$1" \
  --virtual-time-budget="$3" --dump-dom "http://localhost:$port/$2" 2>/dev/null | grep -o 'RESULT [^<]*' > "$tmp/$1.txt"; }
parts="unit wait0 wait1 wait2 auto1-13 auto14-25 later1-15"
for part in $parts; do page "$part" "fight.html?sim#$part" 1500 & jobs="$jobs $!"; done
page live live.html 20000 & jobs="$jobs $!"
node --test tests/*.test.mjs > "$tmp/node.log" 2>&1; node=$?
wait $jobs
cat "$tmp"/*.txt
grep -E '^. (pass|fail) ' "$tmp/node.log"
[ $node = 0 ] && [ "$(cat "$tmp"/*.txt | grep -c ' ok |')" = 8 ] && echo "ALL OK" || { echo "FAILED"; exit 1; }
