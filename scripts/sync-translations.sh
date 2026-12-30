#!/usr/bin/env bash
# sync-translations.sh — Report missing or stale translation keys in each public/locales file.
# Usage: ./scripts/sync-translations.sh
# Exit code 1 if any drift is found, 0 otherwise.

set -euo pipefail
export LC_ALL=C

ROOT="$(cd "$(dirname "$0")/.." && pwd)"

# ── 1. Extract all t("...") keys from source ────────────────────────────────
CODE_KEYS=$(grep -roh '\bt("[^"]*")' "$ROOT/src/" --include='*.tsx' --include='*.ts' \
  | sed 's/^t("//;s/")$//' \
  | sort -u)

# ── 2. Filter out non-translatable keys ──────────────────────────────────────
SKIP_PATTERN='^$|^\*$|^\.$|^/$|^<>$|^ $|^-$|^a$|^y$|^,$'
SKIP_PATTERN+="|^api_key$|^email$|^error$|^files$|^url$"
SKIP_PATTERN+="|^dddd$|^HH:mm$|^l$|^m:ss$"
SKIP_PATTERN+="|^gpt-5-mini$|^nombre_de_plantilla$|^usuario@ejemplo\.com$"
SKIP_PATTERN+="|^\+54 9 11 1234 5678$|^https://ejemplo\.com/webhook$"
SKIP_PATTERN+="|^extra->>|^id,|^\*,"

FILTERED_KEYS=$(echo "$CODE_KEYS" | grep -Ev "$SKIP_PATTERN" || true)

# ── 3. Compare each language's file ─────────────────────────────────────────
json_keys() {
  grep -oP '^\s*"[^"]*"\s*:' "$1" | sed 's/^\s*"//;s/"\s*:$//' | sort -u
}

report() { # $1: heading, $2: file name, $3: keys
  [[ -z "$3" ]] && return
  echo "$1 $2 ($(echo "$3" | wc -l) keys):"
  echo "$3" | sed 's/^/  /'
  echo
  DRIFT=1
}

DRIFT=0
COUNTS=""

for file in "$ROOT"/public/locales/*.json; do
  name=$(basename "$file")
  keys=$(json_keys "$file")
  report "❌ Missing from" "$name" "$(comm -23 <(echo "$FILTERED_KEYS") <(echo "$keys"))"
  report "⚠️  Stale in" "$name" "$(comm -23 <(echo "$keys") <(echo "$FILTERED_KEYS"))"
  COUNTS+=", $(echo "$keys" | wc -l) ${name%.json}"
done

if [[ "$DRIFT" -eq 0 ]]; then
  echo "✅ All translation keys are in sync ($(echo "$FILTERED_KEYS" | wc -l) code keys$COUNTS)"
fi

exit "$DRIFT"
