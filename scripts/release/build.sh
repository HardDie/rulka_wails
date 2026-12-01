#!/usr/bin/env bash
# Build and package one release target (P5.4, ADR 019).
#
#   scripts/release/build.sh <linux|windows|darwin> <version> [outdir]
#
# version is X.Y.Z (the tag without "v"). outdir defaults to dist/.
# Prints the package path on the last line.
# Needs: wails, node, and zip tools (ditto on macOS, 7z or zip on Windows).
set -euo pipefail

target=${1:?target: linux, windows or darwin}
version=${2:?version: X.Y.Z}
outdir=${3:-dist}

if ! [[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "version must be X.Y.Z, got: $version" >&2
  exit 2
fi

root=$(cd "$(dirname "$0")/../.." && pwd)
cd "$root"

case $target in
  linux)   platform=linux/amd64;      label=linux-amd64;    bin=rulka ;;
  windows) platform=windows/amd64;    label=windows-amd64;  bin=Rulka.exe ;;
  darwin)  platform=darwin/universal; label=macos-universal; bin=Rulka.app ;;
  *) echo "unknown target: $target" >&2; exit 2 ;;
esac

# Ubuntu 24.04 ships WebKitGTK 4.1 only.
tags=${WAILS_TAGS-}
if [ "$target" = linux ] && [ -z "$tags" ]; then
  tags=webkit2_41
fi

# Stamp the version into wails.json for Windows file info and Info.plist.
# The file is restored on exit, so a local run leaves no diff.
cp wails.json wails.json.orig
trap 'mv -f wails.json.orig wails.json' EXIT
node -e '
  const fs = require("fs");
  const c = JSON.parse(fs.readFileSync("wails.json", "utf8"));
  c.info = c.info || {};
  c.info.productVersion = process.argv[1];
  fs.writeFileSync("wails.json", JSON.stringify(c, null, 2) + "\n");
' "$version"

args=(build -clean -trimpath -m -platform "$platform" -ldflags "-X main.AppVersion=$version")
if [ -n "$tags" ]; then
  args+=(-tags "$tags")
fi
# wails.json names it Rulka; a Linux binary is lower case (P8.2).
if [ "$target" = linux ]; then
  args+=(-o rulka)
fi
wails "${args[@]}"

if [ "$target" = darwin ]; then
  # Unsigned build: an ad-hoc signature lets Apple Silicon run it.
  codesign --force --deep --sign - "build/bin/$bin"
  codesign --verify --deep --strict "build/bin/$bin"
fi

name=rulka-$version-$label
mkdir -p "$outdir"
outdir=$(cd "$outdir" && pwd)
stage=$(mktemp -d)
trap 'mv -f wails.json.orig wails.json; rm -rf "$stage"' EXIT
mkdir "$stage/$name"
cp -R "build/bin/$bin" "$stage/$name/"
cp LICENSE NOTICE "$stage/$name/"

case $target in
  linux)
    pkg=$outdir/$name.tar.gz
    rm -f "$pkg"
    tar -C "$stage" -czf "$pkg" "$name"
    ;;
  windows)
    pkg=$outdir/$name.zip
    rm -f "$pkg"
    if command -v 7z >/dev/null; then
      (cd "$stage" && 7z a -tzip -bd "$pkg" "$name" >/dev/null)
    else
      (cd "$stage" && zip -qr "$pkg" "$name")
    fi
    ;;
  darwin)
    pkg=$outdir/$name.zip
    rm -f "$pkg"
    # ditto keeps the bundle's symlinks and modes; no xattrs (._ files).
    ditto -c -k --norsrc --noextattr --noacl --keepParent "$stage/$name" "$pkg"
    ;;
esac

echo "$pkg"
