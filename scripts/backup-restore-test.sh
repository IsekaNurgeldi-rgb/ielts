#!/usr/bin/env bash
# Verifies that a D1 export can be restored into a SEPARATE database and that row counts match.
# Local by default (never touches production). For remote: SOURCE_FLAGS=--remote with a staging target.
set -euo pipefail
SRC=${SRC:-bandroom-dev}; DST=${DST:-bandroom-restore-test}; OUT=${OUT:-backups/backup-$(date -u +%Y%m%dT%H%M%SZ).sql}
FLAGS=${SOURCE_FLAGS:---local}
mkdir -p "$(dirname "$OUT")"
npx wrangler d1 export "$SRC" $FLAGS --output "$OUT"
echo "export: $OUT ($(wc -c < "$OUT") bytes)"
rm -rf .wrangler/state/v3/d1/restore-test 2>/dev/null || true
npx wrangler d1 execute "$DST" --local --persist-to .wrangler/restore-test --file "$OUT" --yes >/dev/null
for t in users applications payments entitlements exam_attempts audit_log; do
  a=$(npx wrangler d1 execute "$SRC" $FLAGS --json --command "SELECT COUNT(*) c FROM $t" | node -e "console.log(JSON.parse(require('fs').readFileSync(0))[0].results[0].c)")
  b=$(npx wrangler d1 execute "$DST" --local --persist-to .wrangler/restore-test --json --command "SELECT COUNT(*) c FROM $t" | node -e "console.log(JSON.parse(require('fs').readFileSync(0))[0].results[0].c)")
  [ "$a" = "$b" ] && echo "OK   $t: $a" || { echo "FAIL $t: source=$a restored=$b"; exit 1; }
done
echo "RESTORE VERIFIED"
