#!/usr/bin/env bash
# Cross-check ILSpy output against REA's own metadata reader.
# Usage: scripts/re/check-rea.sh <Rulka dir>
# Needs scripts/re/decompile.sh to have run first.
# Writes re/rea-members.json (git-ignored).
set -euo pipefail

game=${1:?usage: check-rea.sh <Rulka dir>}
rea_version=${REA_VERSION:-6.10.1}

dll=$(find "$game" -path '*Data/Managed/Assembly-CSharp.dll' | head -1)
[ -n "$dll" ] || { echo "no *Data/Managed/Assembly-CSharp.dll under $game" >&2; exit 1; }

root=$(cd "$(dirname "$0")/../.." && pwd)
src="$root/re/src/Assembly-CSharp"
[ -d "$src" ] || { echo "run scripts/re/decompile.sh first" >&2; exit 1; }

json="$root/re/rea-members.json"
# Run npx outside the repo so it never picks up our package.json.
(cd "${TMPDIR:-/tmp}" && npx -y "rea-agents@$rea_version" inspect-managed-members "$dll" --json) > "$json"
python3 -I "$root/scripts/re/compare_types.py" "$json" "$src"
