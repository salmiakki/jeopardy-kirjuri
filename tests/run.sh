#!/bin/bash
# All checks: the modules in Node, the page in headless Chrome. Four browsers at a time, or JOBS=6.
cd "$(dirname "$0")/.." || exit 1
chrome="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
tmp="$(mktemp -d)"; port=$((20000 + RANDOM % 20000))
cp -R prototype/. "$tmp"; cp -R tests/browser "$tmp"
sed 's#<script src="../app.js"></script>#<script>KIRJURI_MOOMINS = 1</script>&<script src="../browser/fight.js"></script>#' prototype/score-only/index.html > "$tmp/score-only/fight.html"
sed 's#<script src="../app.js"></script>#<script>KIRJURI_MOOMINS = 1</script>&<script src="../browser/live.js"></script>#' prototype/score-only/index.html > "$tmp/score-only/live.html"
sed 's#<script src="../app.js"></script>#<script>KIRJURI_MOOMINS = 1</script>&<script src="../browser/pages.js"></script>#' prototype/score-only/index.html > "$tmp/score-only/pages.html"
sed 's#<script src="../app.js"></script>#<script>KIRJURI_MOOMINS = 1</script>&<script src="../browser/evening.js"></script>#' prototype/score-only/index.html > "$tmp/score-only/evening.html"
sed 's#<script src="../app.js"></script>#<script>KIRJURI_MOOMINS = 1</script>&<script src="../browser/tab.js"></script>#' prototype/score-only/index.html > "$tmp/score-only/tab.html"
sed 's#^</body>#<script type="module" src="tests/page.js"></script>&#' prototype/inline-questions/index.html > "$tmp/inline-questions/check.html"  # the page with the themes, next to the real fight
python3 -m http.server $port --bind 127.0.0.1 --directory "$tmp" >/dev/null 2>&1 & server=$!
trap 'kill $server; wait $server 2>/dev/null; rm -rf "$tmp"' EXIT
sleep 1
page() { perl -e 'alarm 90; exec @ARGV' "$chrome" --headless --disable-gpu --no-first-run --user-data-dir="$tmp/profile-$1" \
  --virtual-time-budget="$3" --dump-dom "http://localhost:$port/$2" 2>/dev/null | grep -o 'RESULT [^<]*' > "$tmp/$1.txt"; [ -s "$tmp/$1.txt" ] || echo "RESULT $1: no answer in 90 seconds" > "$tmp/$1.txt"; }
parts="unit stay cases wrong talk talk2 wait0 wait1 wait2 auto1-13 auto14-25 later1-15"
node --test tests/*.test.mjs prototype/inline-questions/tests/*.test.mjs > "$tmp/node.log" 2>&1; node=$?
export -f page; export chrome tmp port
{ echo "live score-only/live.html 20000"; echo "pages score-only/pages.html 8000"; echo "tab score-only/tab.html 8000"; echo "evening score-only/evening.html?sim 8000"; echo "full inline-questions/check.html 25000"; echo "full-sim inline-questions/check.html?sim 25000"; for part in $parts; do echo "$part score-only/fight.html?sim#$part 1500"; done; } | xargs -P "${JOBS:-4}" -L 1 bash -c 'page "$@"' _
cat "$tmp"/*.txt
grep -E '^. (pass|fail) ' "$tmp/node.log"
[ $node = 0 ] && [ "$(cat "$tmp"/*.txt | grep -c ' ok |')" = $(($(echo $parts | wc -w) + 6)) ] && echo "ALL OK" || { echo "FAILED"; exit 1; }
