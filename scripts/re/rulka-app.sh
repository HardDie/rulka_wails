#!/usr/bin/env bash
# Build re/RulkaRef.app: a tiny macOS wrapper that runs Rulka.exe in its
# Whisky bottle with Whisky's Wine, then open it.
# Usage: scripts/re/rulka-app.sh <Rulka dir>   (…/Bottles/<id>/drive_c/Rulka)
# Why: a bare Wine window has no app bundle, so screen tools cannot target it.
# WINEMSYNC=1 matches the bottle's "msync" setting; without it Rulka draws black.
set -euo pipefail

game=$(cd "${1:?usage: rulka-app.sh <Rulka dir>}" && pwd)
[ -f "$game/Rulka.exe" ] || { echo "no Rulka.exe in $game" >&2; exit 1; }
bottle=$(cd "$game/../.." && pwd)
wine="$HOME/Library/Application Support/com.isaacmarovitz.Whisky/Libraries/Wine/bin/wine64"
[ -x "$wine" ] || { echo "Whisky's Wine not found: $wine" >&2; exit 1; }

root=$(cd "$(dirname "$0")/../.." && pwd)
app="$root/re/RulkaRef.app/Contents"
mkdir -p "$app/MacOS"
cat > "$app/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>local.rulkaref</string>
<key>CFBundleName</key><string>RulkaRef</string>
<key>CFBundleExecutable</key><string>run</string>
<key>CFBundlePackageType</key><string>APPL</string>
</dict></plist>
PLIST
cat > "$app/MacOS/run" <<RUN
#!/bin/sh
cd "$game"
export WINEPREFIX="$bottle" WINEDEBUG=fixme-all WINEMSYNC=1 GST_DEBUG=1
exec "$wine" Rulka.exe
RUN
chmod +x "$app/MacOS/run"
open "$root/re/RulkaRef.app"
