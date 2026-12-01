#!/usr/bin/env bash
# Smoke test of a built app (P5.4, ADR 019).
#
#   scripts/release/smoke.sh <binary or .app> <version>
#
# 1. --version prints the stamped version.
# 2. The app starts with a temp config dir and the OBS server enabled.
# 3. The OBS page and its state stream answer.
# 4. The app is still alive after that, then it is killed.
# Linux needs a display: run it under xvfb-run.
set -euo pipefail

app=${1:?binary or .app}
version=${2:?version}
wait_s=${SMOKE_WAIT:-60}

bin=$app
if [[ $app == *.app ]]; then
  bin=$app/Contents/MacOS/$(basename "$app" .app)
fi
[ -x "$bin" ] || { echo "not executable: $bin" >&2; exit 1; }

# On GitHub Actions a failure is also an annotation: job logs need admin
# rights to read, annotations do not.
annotate() {
  if [ -n "${GITHUB_ACTIONS:-}" ]; then
    while IFS= read -r line; do echo "::error title=smoke::$line"; done
  fi
}

windows=false
case $(uname -s) in MINGW*|MSYS*|CYGWIN*) windows=true ;; esac

got=$("$bin" --version 2>&1 | tr -d '\r' || true)
if [ "$got" != "$version" ]; then
  echo "--version: got '$got', want '$version'" | tee /dev/stderr | annotate
  exit 1
fi
echo "version ok: $got"

# A fresh config dir, so runner state does not matter.
tmp=$(mktemp -d)
export HOME=$tmp
export XDG_CONFIG_HOME=$tmp/config
case $(uname -s) in
  Darwin) cfg=$HOME/Library/Application\ Support/rulka_wails ;;
  Linux)  cfg=$XDG_CONFIG_HOME/rulka_wails ;;
  *)      cfg=$tmp/appdata/rulka_wails ;;
esac
if $windows; then
  mkdir -p "$tmp/appdata" "$tmp/localappdata"
  APPDATA=$(cygpath -w "$tmp/appdata")
  LOCALAPPDATA=$(cygpath -w "$tmp/localappdata")
  export APPDATA LOCALAPPDATA
fi
mkdir -p "$cfg"
port=${SMOKE_PORT:-$((20000 + RANDOM % 20000))}
printf '{"enabled":true,"port":%d,"host":"127.0.0.1"}\n' "$port" >"$cfg/overlay.json"

log=$tmp/app.log
"$bin" >"$log" 2>&1 &
pid=$!

stop() {
  kill "$pid" 2>/dev/null || true
  if $windows; then
    # /T: also the WebView2 children, which hold their profile files.
    taskkill //F //T //IM "$(basename "$bin")" >/dev/null 2>&1 || true
  fi
  wait "$pid" 2>/dev/null || true
}
fail() {
  echo "smoke: $*" >&2
  echo "--- app log ---" >&2
  cat "$log" >&2 || true
  { echo "$*"; tail -n 30 "$log" 2>/dev/null || true; } | annotate
  stop
  exit 1
}

url=http://127.0.0.1:$port
page=
for _ in $(seq "$wait_s"); do
  kill -0 "$pid" 2>/dev/null || fail "app exited early"
  if page=$(curl -fsS --max-time 2 "$url/" 2>/dev/null); then
    break
  fi
  sleep 1
done
[ -n "$page" ] || fail "no OBS page on $url after ${wait_s}s"
grep -q 'id="overlay"' <<<"$page" || fail "OBS page has no overlay root"
echo "page ok: $url/"

events=$(curl -sSN --max-time 3 "$url/events" 2>/dev/null || true)
grep -q '^event: state' <<<"$events" || fail "no state event on $url/events"
echo "events ok"

sleep 3
kill -0 "$pid" 2>/dev/null || fail "app exited after start"
echo "alive ok"
stop
# Best effort: on Windows, WebView2 helpers may hold their files for a
# moment after the kill. The runner's temp dir is discarded anyway.
for _ in 1 2 3 4 5; do
  rm -rf "$tmp" 2>/dev/null && break
  sleep 1
done
echo "smoke ok"
