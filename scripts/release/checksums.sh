#!/usr/bin/env bash
# Write SHA256SUMS for the packages in a folder (P5.4).
#
#   scripts/release/checksums.sh [dir]
set -euo pipefail

cd "${1:-dist}"
shopt -s nullglob
files=(*.zip *.tar.gz)
if [ ${#files[@]} -eq 0 ]; then
  echo "no packages in $PWD" >&2
  exit 1
fi
if command -v sha256sum >/dev/null; then
  sha256sum "${files[@]}" >SHA256SUMS
else
  shasum -a 256 "${files[@]}" >SHA256SUMS
fi
cat SHA256SUMS
