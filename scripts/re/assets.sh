#!/usr/bin/env bash
# Extract Rulka's assets and copy the ones the port uses.
# Usage: scripts/re/assets.sh <Rulka dir>
# Full dump: re/assets/ (git-ignored). Used files: frontend/src/assets/,
# as listed in scripts/re/used-assets.tsv. Sounds become mono MP3.
set -euo pipefail

game=${1:?usage: assets.sh <Rulka dir>}
[ -f "$game"/*_Data/data.unity3d ] || { echo "no *_Data/data.unity3d under $game" >&2; exit 1; }

root=$(cd "$(dirname "$0")/../.." && pwd)
command -v ffmpeg >/dev/null || { echo "install: brew install ffmpeg" >&2; exit 1; }

# UnityPy in a venv under re/; created on the first run.
# TypeTreeGeneratorAPI rebuilds the stripped MonoBehaviour typetrees.
venv="$root/re/.venv"
if ! "$venv/bin/python" -I -c "import UnityPy, TypeTreeGeneratorAPI" 2>/dev/null; then
  python3 -m venv "$venv"
  "$venv/bin/python" -I -m pip install --quiet "UnityPy==1.25.4" "TypeTreeGeneratorAPI==0.0.10"
fi

dump="$root/re/assets"
rm -rf "$dump"
"$venv/bin/python" -I "$root/scripts/re/assets.py" "$game" "$dump"

dest="$root/frontend/src/assets"
index="$dump/index.tsv"
while IFS=$'\t' read -r file type name pid; do
  case "$file" in ''|'#'*) continue ;; esac
  src=$(awk -F'\t' -v t="$type" -v p="$pid" '$1 == t && $4 == p { print $5; exit }' "$index")
  [ -n "$src" ] || { echo "not in the dump: $type $name ($pid)" >&2; exit 1; }
  mkdir -p "$(dirname "$dest/$file")"
  if [ "$type" = AudioClip ]; then
    ffmpeg -nostdin -v error -y -i "$dump/$src" -ac 1 -c:a libmp3lame -q:a 4 "$dest/$file"
  else
    cp "$dump/$src" "$dest/$file"
  fi
done < "$root/scripts/re/used-assets.tsv"

# Rulka renders Microsoft Tahoma, which we may not ship (ADR 002).
# Wine's metric-compatible Tahoma (LGPL-2.1+) comes with Whisky.
wine_fonts=${WINE_FONTS:-"$HOME/Library/Application Support/com.isaacmarovitz.Whisky/Libraries/Wine/share/wine/fonts"}
mkdir -p "$dest/fonts"
for f in tahoma.ttf tahomabd.ttf; do
  cp "$wine_fonts/$f" "$dest/fonts/wine-$f"
done
echo "done: $dest"
