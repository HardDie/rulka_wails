# 21. Self-update from GitHub releases

* **Status:** Accepted
* **Date:** 2026-12-01
* **Authors:** @HardDie

---

## Context

1. P8.4: the app replaces itself with a newer release.
2. Owner decisions of 2026-12-01 (phase 8).
   1. Check, download with progress, restart with the new app.
   2. Modelled on `HardDie/ytmemchat_wails`, `bindings/update`.
3. Releases come from ADR 019.
   1. Tags `vX.Y.Z`; the latest release on GitHub.
   2. Packages `rulka-<ver>-<label>.<ext>` and `SHA256SUMS`.
   3. Builds are unsigned; macOS gets an ad-hoc signature.
4. v0.1.0 has no updater and used `rulka_wails-*` names.
5. OS-specific code lives only in `internal/platform/` (CLAUDE.md §2).

## Considered options

1. **Swap in process, start the new app after shutdown**
   1. Won.
   2. Plain Go renames; no helper script to write and quote.
   3. Errors of the swap reach the window.
2. **Helper script after exit, as ytmemchat does**
   1. Lost.
   2. A shell or PowerShell script per OS, with quoting of paths.
   3. A failed swap is never shown to the user.
3. **Download into the OS temp folder and unpack there**
   1. Lost.
   2. The final rename may cross file systems.
4. **Stage next to the app**
   1. Won.
   2. The final renames stay on one file system.
   3. A read-only folder fails before the download.

## Decision

Use options 1 and 4.

1. Package `internal/update`, pure Go.
   1. Inputs are values: version, GOOS, GOARCH, executable path, API URL.
   2. So tests run every OS layout on any OS.
2. Check.
   1. `GET {api}/repos/HardDie/rulka_wails/releases/latest`.
   2. User-Agent `Rulka-updater`; no token, no user data.
   3. 15 s timeout for the query and for `SHA256SUMS`.
   4. The tag must be `vX.Y.Z`; newer means a higher X, Y, Z.
   5. A version that is not `X.Y.Z` (`dev`) never asks.
   6. If the API fails for any reason, the site is asked.
   7. `HEAD github.com/HardDie/rulka_wails/releases/latest` redirects to the tag.
   8. Then the package and `SHA256SUMS` links are built from the tag.
   9. The checksum is still verified.
   10. If both fail, the error shows both reasons.
3. Package pick.
   1. linux/amd64: `rulka-<ver>-linux-amd64.tar.gz`, payload `rulka`.
   2. windows/amd64: `rulka-<ver>-windows-amd64.zip`, payload `Rulka.exe`.
   3. darwin/amd64 and arm64: `rulka-<ver>-macos-universal.zip`, `Rulka.app`.
   4. Exact names only, so `rulka_wails-*` is never picked.
   5. Other platforms get an error.
4. Download.
   1. Progress: bytes done and total, -1 if unknown.
   2. A context cancels it.
   3. No bytes for 30 s: stalled; at most 512 MB.
   4. SHA-256 is computed while streaming and compared with `SHA256SUMS`.
5. Extract.
   1. Into `.rulka-update-*` next to the app.
   2. No absolute paths, no `..`, no drive letters.
   3. Symlinks only inside the folder; nothing written through one.
   4. No hard links or devices; set-id bits dropped.
   5. At most 10 000 entries and 1 GB.
   6. The payload must sit at `rulka-<ver>-<label>/<payload>`.
6. Replace.
   1. Linux: chmod, then one rename over the binary.
   2. Windows: the running exe is renamed to `Rulka.exe.old`, then the new one moved in.
   3. macOS: the bundle is found from `X.app/Contents/MacOS/<exe>`.
   4. macOS: the whole `.app` goes to `Rulka.app.old`, the new one moves in.
   5. A failed second rename moves the old app back.
   6. The next start removes `.old` and stage folders, retrying 10 s.
7. Restart.
   1. `Restart` swaps, then quits the window.
   2. `OnShutdown` stops the OBS server, then starts the new app.
   3. So the new app finds the OBS port free.
   4. Same arguments; `platform.Launch` detaches it.
   5. macOS starts the bundle by `open -n <app> --args …`.
8. Binding `bindings.Update`, for P8.5.
   1. `Version`, `Status`, `Check`, `Download`, `Cancel`, `Restart`.
   2. Event `update:status` with the whole `UpdateStatus`.
   3. States: idle, checking, upToDate, available, downloading, ready, error, dev.
   4. Progress events at most every 100 ms; first and last always.
   5. `Download` returns at once; the result arrives as an event.
9. Quarantine.
   1. Go's HTTP client sets no `com.apple.quarantine`.
   2. The new bundle keeps its ad-hoc signature; Gatekeeper does not ask again.
10. Update panel on Home (P8.5, UC-26).
    1. Bottom right: `v<version>`, or `dev`; an Update button left of it.
    2. Update opens a panel that slides up from the page bottom.
    3. Opening checks once, while the state is idle.
    4. Close or Escape hides it; a download keeps running.
    5. Retry downloads again once a newer release was found, else checks.
    6. The release page is plain text; no browser is opened.
    7. State to view: `frontend/src/lib/update.ts`, tested by Vitest.

## Consequences

### Positive

1. One click updates on all three OSes, without an installer.
2. A tampered or truncated package is never installed.
3. All OS layouts are unit tested on every CI runner.

### Negative and risks

1. A read-only install folder cannot update.
   1. `/usr/bin`, a translocated macOS app, `Program Files`.
   2. The error says so; the user updates by hand.
2. `SHA256SUMS` comes from the same release.
   1. It guards against broken downloads, not a compromised repo.
3. The full path, from a real older release to a newer one, needs two releases.
   1. The first release with the updater is the first that can be checked.
4. GitHub's unauthenticated API allows 60 requests per hour per IP.
   1. Over the limit it answers 403; the site is asked instead.
5. Built links depend on GitHub's URL scheme and our package names.
   1. A missing file is found at download, not at check.

### Neutral

1. Windows and Linux on arm64 have no package and get an error.
2. Notes: wiki [Update](../wiki/Update.md).
