# Update

How the app replaces itself with a newer GitHub release (P8.4). Decision record: ADR 021 (`docs/architecture/021-self-update.md`). The update panel that drives it is P8.5.

## Files

| File | Role |
|------|------|
| `internal/update/version.go` | `ParseVersion` (`X.Y.Z` or `vX.Y.Z`), `Compare`, `IsRelease` |
| `internal/update/asset.go` | `PackageFor(goos, goarch)`: package name, archive type, payload, install kind; `PickAsset` |
| `internal/update/sums.go` | `ParseSums` (sha256sum format), `SumFor`, `Verify` |
| `internal/update/github.go` | `Client`: `Latest`, `Fetch` (small files), `Download` (progress, cancel, stall, size limit) |
| `internal/update/extract.go` | `Extract`: safe `.zip` and `.tar.gz` unpacking with limits |
| `internal/update/install.go` | `Locate` (exe or `.app`), `Stage`, `Replace`, `Cleanup` |
| `internal/update/updater.go` | `Updater`: `Check`, `Download`, `Apply`, `Cleanup` |
| `internal/platform/` | `GOOS`, `GOARCH`, `Executable`, `Launch` (detached start; `open -n` for a bundle) |
| `bindings/update.go` | Wails binding `Update`, states, `update:status` |
| `app.go` | Wires the updater; relaunch in `shutdown`; cleanup in `startup` |
| `frontend/e2e/wails-mock.ts` | Mocked `Update` for Vite and Playwright (`wailsUpdate` fixture option) |

## Flow

1. `Check()` — `GET https://api.github.com/repos/HardDie/rulka_wails/releases/latest` with `User-Agent: Rulka-updater`. A `dev` build (any version that is not `X.Y.Z`) asks nothing and stays in `dev`. If the tag is newer, the release must have the package for this platform and `SHA256SUMS`, or the check fails.
2. `Download()` — returns at once. In the background: is the app's folder writable; fetch `SHA256SUMS`; stream the package into the OS temp folder while hashing it; compare; unpack into `.rulka-update-<random>/` next to the app; check that `rulka-<ver>-<label>/<payload>` is there. The temp archive is always removed.
3. `Restart()` — `Replace` swaps the staged app in, then the window quits. `OnShutdown` stops the OBS server and then starts the new app with the same arguments, so the port is free.
4. The next start (release builds only) removes `<app>.old` and any `.rulka-update-*` folder, retrying for 10 s because a Windows exe may still be closing.

## Packages

| GOOS/GOARCH | Asset | Payload | Replace |
|-------------|-------|---------|---------|
| linux/amd64 | `rulka-<ver>-linux-amd64.tar.gz` | `rulka` | chmod (exec bits kept or added), one `rename` over the binary |
| windows/amd64 | `rulka-<ver>-windows-amd64.zip` | `Rulka.exe` | running `Rulka.exe` → `Rulka.exe.old`, new exe → `Rulka.exe` |
| darwin/amd64, darwin/arm64 | `rulka-<ver>-macos-universal.zip` | `Rulka.app` | `Rulka.app` → `Rulka.app.old`, new bundle → `Rulka.app` |

Names must match exactly, so the v0.1.0 `rulka_wails-*` assets are never picked. Other platforms get `ErrNoPackage`. A failed second rename puts the old app back.

## States and event

`bindings.Update` sends the whole `UpdateStatus` as `update:status` on every change; `Status()` gives the current one.

```json
{"state": "downloading", "current": "0.2.0", "latest": "0.3.0",
 "notesUrl": "https://github.com/HardDie/rulka_wails/releases/tag/v0.3.0",
 "done": 1048576, "total": 31457280, "error": ""}
```

| State | Meaning | Next |
|-------|---------|------|
| `dev` | Not a release build; never changes | — |
| `idle` | Nothing asked yet | `Check` → `checking` |
| `checking` | Asking GitHub | `upToDate`, `available`, `error` |
| `upToDate` | Latest is not newer | `Check` |
| `available` | A newer release has a package here | `Download` → `downloading` |
| `downloading` | `done`/`total` bytes (`total` -1 if unknown); events at most every 100 ms | `ready`, `error`, `Cancel` → `available` |
| `ready` | Verified and staged next to the app | `Restart` |
| `error` | `error` holds the text; `Download` may be retried if the check found an update | `Check`, `Download` |

`Download` and `Restart` in the wrong state reject with `update: not now`. `Check` during a download or with a download ready returns the state unchanged.

## Safety

* Only HTTPS to GitHub; no token, no user data; the User-Agent is `Rulka-updater`.
* The package must match its line in `SHA256SUMS`. This catches broken or truncated downloads; it does not protect against a compromised repository (same source).
* Extraction rejects absolute paths, `..`, drive letters, hard links, devices, symlinks pointing outside the stage folder, and any entry under a symlink. Set-id bits are dropped. Limits: 512 MB archive, 10 000 entries, 1 GB unpacked.

## Limits

* The app's folder must be writable. `/usr/bin`, `C:\Program Files` or a macOS app run from a translocated (quarantined, not moved) location give `cannot write to the app's folder`; move the app or update by hand.
* macOS: Go's HTTP client does not set `com.apple.quarantine`, so the new bundle is not quarantined, and the ad-hoc signature from `build.sh` survives the unpack (checked with `codesign --verify --deep --strict` on a real bundle). Gatekeeper does not ask again.
* GitHub allows 60 unauthenticated API requests per hour per IP; the panel checks only when asked.

## Tests

* `internal/update`: versions, package names for every OS/arch, `SHA256SUMS` parsing, extraction attacks and limits, replace for all three layouts on any OS (including a running exe renamed aside), and the whole flow against an `httptest` GitHub with packages built in the test.
* `bindings/update_test.go`: states, events, progress throttle, cancel, retry, and the binding on the real updater.
* `internal/platform`: `Launch` starts the test binary as a detached helper.
* `frontend/e2e/update-mock.spec.ts`: the mock follows the Go states.

The full path from one real release to the next can only run once a release newer than the first one with the updater exists. To check it by hand: install that first release, publish a newer tag, press Update, and confirm `--version` of the restarted app.
