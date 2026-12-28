#!/usr/bin/env bash
# Takes down the old APKs of readestPM (Sơn's choice, 28/12/2026): the three
# newest official releases stay, and everything that is not an old APK of ours:
# "test-ios" and "test" (the test builds) and "voices-v1", which the app
# downloads its voices from.
#
#   clean-releases.sh            lists what would go
#   clean-releases.sh --delete   deletes it
#
# The tags stay, so the source of every version is still there.
set -euo pipefail

KEEP=3
repo=${GITHUB_REPOSITORY:-PrimoGin/readestPM}

# Only these two names are ever looked at: readestpm-v<version>-<build> and the
# first builds, mp3-v<version>-<build>.
old=$(gh api --paginate "repos/$repo/releases?per_page=100" --jq '.[] | select(.draft | not) | [.id, .tag_name] | @tsv' \
  | awk -F'\t' -v keep="$KEEP" '
      $2 ~ /^readestpm-v[0-9.]+-[0-9]+$/ { build = $2; sub(/.*-/, "", build); ours[build + 0] = $0; if (build + 0 > top) top = build + 0 }
      $2 ~ /^mp3-v[0-9.]+-[0-9]+$/ { print }
      END { for (i = top; i > 0; i--) if (i in ours) { if (seen < keep) seen++; else print ours[i] } }')

[ -n "$old" ] || { echo "Nothing old to take down."; exit 0; }
while IFS=$'\t' read -r id tag; do
  if [ "${1:-}" = --delete ]; then
    gh api -X DELETE "repos/$repo/releases/$id" --silent
    echo "deleted $tag"
  else
    echo "old: $tag"
  fi
done <<< "$old"
