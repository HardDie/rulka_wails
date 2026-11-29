#!/usr/bin/env bash
# Decompile Rulka's C# code with ILSpy (the no-MCP fallback to REA).
# Usage: scripts/re/decompile.sh <Rulka dir>
# Output: re/src/<dll>/ (git-ignored). Never commit it.
set -euo pipefail

game=${1:?usage: decompile.sh <Rulka dir>}

managed=$(find "$game" -type d -name Managed -path '*Data*' | head -1)
[ -n "$managed" ] || { echo "no *Data/Managed folder under $game" >&2; exit 1; }

export DOTNET_ROOT=${DOTNET_ROOT:-/opt/homebrew/opt/dotnet/libexec}
ilspy=${ILSPYCMD:-$HOME/.dotnet/tools/ilspycmd}
command -v "$ilspy" >/dev/null || {
  echo "install: brew install dotnet && dotnet tool install -g ilspycmd" >&2
  exit 1
}

root=$(cd "$(dirname "$0")/../.." && pwd)
out="$root/re/src"
mkdir -p "$out"

for dll in Assembly-CSharp.dll ${EXTRA_DLLS:-}; do
  base=${dll%.dll}
  echo "decompiling $dll"
  rm -rf "${out:?}/$base"
  "$ilspy" -p -r "$managed" -o "$out/$base" "$managed/$dll" >/dev/null
done
echo "done: $out"
