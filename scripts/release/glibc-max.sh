#!/usr/bin/env bash
# Fail if a Linux binary needs a newer glibc than <max> (P8.1, ADR 019).
#
#   scripts/release/glibc-max.sh <binary> <max>
#
# max is X.Y, e.g. 2.34 (Debian 12 has 2.36, Ubuntu 22.04 has 2.35).
# Reads the GLIBC_x.y version needs by objdump -T (binutils or llvm).
set -euo pipefail

bin=${1:?binary}
max=${2:?max glibc version, e.g. 2.34}

if ! [[ $max =~ ^[0-9]+\.[0-9]+(\.[0-9]+)?$ ]]; then
  echo "max must be X.Y, got: $max" >&2
  exit 2
fi
[ -f "$bin" ] || { echo "no such file: $bin" >&2; exit 2; }

syms=$(objdump -T "$bin")
versions=$(grep -oE 'GLIBC_[0-9]+(\.[0-9]+)+' <<<"$syms" | sed 's/^GLIBC_//' | sort -u || true)
if [ -z "$versions" ]; then
  echo "no GLIBC_ symbols in $bin" >&2
  exit 1
fi

# Highest version, compared field by field as numbers; then "ok" or "over".
read -r highest verdict < <(awk -v max="$max" '
  function newer(a, b,   x, y, i) {
    split(a, x, "."); split(b, y, ".")
    for (i = 1; i <= 3; i++) {
      if (x[i] + 0 != y[i] + 0) return x[i] + 0 > y[i] + 0
    }
    return 0
  }
  { if (top == "" || newer($0, top)) top = $0 }
  END { print top, (newer(top, max) ? "over" : "ok") }
' <<<"$versions")

echo "highest glibc: $highest (max $max)"
if [ "$verdict" != ok ]; then
  echo "$bin needs GLIBC_$highest, newer than $max" >&2
  grep -E "GLIBC_$highest([^.0-9]|$)" <<<"$syms" >&2 || true
  exit 1
fi
echo "glibc ok"
