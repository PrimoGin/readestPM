#!/usr/bin/env bash
# Fetches Mihon at the commit in mihon.lock into manga/mihon and turns its app
# into readestPMG, a library inside readestPM (see README.md). Safe to re-run:
# it starts again from a clean checkout of that commit each time.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo=$(sed -n 's/^repo=//p' "$here/mihon.lock")
commit=$(sed -n 's/^commit=//p' "$here/mihon.lock")
dest="$here/mihon"

if [ ! -d "$dest/.git" ]; then
  rm -rf "$dest"
  git init -q "$dest"
  git -C "$dest" remote add origin "$repo"
fi
if ! git -C "$dest" cat-file -e "$commit^{commit}" 2>/dev/null; then
  git -C "$dest" fetch -q --depth 1 origin "$commit"
fi
git -C "$dest" checkout -q --force "$commit"
git -C "$dest" clean -qfdx

cp -R "$here/overlay/." "$dest/"
python3 "$here/patch_mihon.py" "$dest" "$(sed -n 's/^version=//p' "$here/mihon.lock")"
echo "readestPMG ready in $dest (Mihon $commit)"
