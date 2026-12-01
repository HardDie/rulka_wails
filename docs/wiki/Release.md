# Release

How release packages are built and published (P5.4). Decision record: ADR 019 (`docs/architecture/019-release-builds.md`).

## Files

| File | Role |
|------|------|
| `.github/workflows/release.yml` | Workflow: build and smoke test on three OSes, then checksums and the GitHub Release |
| `scripts/release/build.sh` | `build.sh <linux\|windows\|darwin> <X.Y.Z> [outdir]`: stamps the version, runs `wails build`, packages |
| `scripts/release/smoke.sh` | `smoke.sh <binary or .app> <X.Y.Z>`: starts the built app and probes the OBS page |
| `scripts/release/glibc-max.sh` | `glibc-max.sh <binary> <X.Y>`: fails if the binary needs a `GLIBC_` version above `X.Y` (`objdump -T`) |
| `scripts/release/checksums.sh` | `checksums.sh [dir]`: writes `SHA256SUMS` for the `.zip` and `.tar.gz` files |
| `main.go` | `AppVersion` (default `dev`), `--version` |
| `wails.json` | `info`: product name, copyright, `productVersion` (`0.0.0` in the repo) |

## Cutting a release

1. Make sure CI is green on `main`.
2. Optional dry run: push the commit to a branch named `release-test/<anything>`, e.g. `git push origin HEAD:release-test/v0.1.0`. The workflow builds, smoke tests and uploads the packages as workflow artifacts (`package-<target>`, `release-<run>`), with version `0.0.<run number>`. No Release is made. Delete the branch afterwards.
3. Tag and push: `git tag v0.1.0 && git push origin v0.1.0`.
4. The workflow publishes the GitHub Release `v0.1.0` with the three packages and `SHA256SUMS`; notes are generated from the commits.

Tags must be `vX.Y.Z`. Anything else (`v0.1`, `v0.1.0-rc1`) fails in `build.sh`, because the Windows file version takes numbers only.

## Workflow

| Job | Runs on | Steps |
|-----|---------|-------|
| `build` (matrix `linux`, `windows`, `darwin`) | `ubuntu-latest`, `windows-latest`, `macos-latest` | Go from `go.mod`, Node 24, Wails CLI v2.17.1, Linux GTK/WebKitGTK 4.1 and `xvfb`, `make frontend-deps`, version, `build.sh`, `smoke.sh`, Linux `glibc-max.sh … 2.34`, upload `dist/` |
| `linux-compat` (matrix `debian:12`, `ubuntu:22.04`) | `ubuntu-latest`, in that container | Runtime packages only (`libgtk-3-0 libwebkit2gtk-4.1-0 xvfb xauth curl ca-certificates procps`), download `package-linux`, unpack, `xvfb-run -a smoke.sh` on the packaged binary |
| `release` | `ubuntu-latest` | Download the three packages, `checksums.sh`, check there are three, upload them all; on a tag, `gh release create --verify-tag --generate-notes` |

`release` needs `build` and `linux-compat`, so a tag cannot publish a Linux package that fails on Debian 12 or Ubuntu 22.04. Only `release` has `contents: write`. The Release uses the built-in `GITHUB_TOKEN`; no secrets are needed.

## Packages

| File | Contents |
|------|----------|
| `rulka-<ver>-windows-amd64.zip` | `rulka-<ver>-windows-amd64/` with `Rulka.exe`, `LICENSE`, `NOTICE` |
| `rulka-<ver>-linux-amd64.tar.gz` | `rulka-<ver>-linux-amd64/` with `rulka`, `LICENSE`, `NOTICE` |
| `rulka-<ver>-macos-universal.zip` | `rulka-<ver>-macos-universal/` with `Rulka.app`, `LICENSE`, `NOTICE` |
| `SHA256SUMS` | `sha256sum` lines for the three packages |

Wails names the app `Rulka` (`wails.json`); `build.sh` adds `-o rulka` on Linux for a lower-case binary. v0.1.0 still used `rulka_wails` for the packages, the binary and the bundle; P8.2 renamed them.

The in-app updater ([Update](Update), ADR 021) picks packages by exactly these names and checks them against `SHA256SUMS`, so renaming a package breaks updates from older versions.

* Windows: a portable `.exe`, no installer. It needs the WebView2 runtime (part of Windows 10/11).
* Linux: built on Ubuntu 24.04 with `-tags webkit2_41`; it needs glibc 2.34+, GTK 3, WebKitGTK 4.1 and libsoup 3 at run time (`libgtk-3-0 libwebkit2gtk-4.1-0` on Debian/Ubuntu, `webkit2gtk4.1` on Fedora). See "Linux minimum" below.
* macOS: `wails build -platform darwin/universal` (amd64 + arm64), ad-hoc signed by `codesign --sign -`, zipped by `ditto` without extended attributes.
* The icon comes from `build/appicon.png` and `build/windows/icon.ico` (Rulka's own, P7.4).

## Version stamp

`build.sh` takes the version from the workflow: the tag without `v`, or `0.0.<run number>` on a dry run.

* It writes the version to `info.productVersion` in `wails.json` for the build and restores the file on exit. Wails fills it into `build/windows/info.json` (file and product version) and `build/darwin/Info.plist` (`CFBundleShortVersionString`, `CFBundleVersion`).
* It links it into the binary: `-ldflags "-X main.AppVersion=<ver>"`. `rulka --version` (macOS: `Rulka.app/Contents/MacOS/Rulka --version`) prints it and the app logs it on start. Other builds say `dev`.

## Smoke test

`smoke.sh` runs on the built app of each OS, before upload:

1. `--version` must print the stamped version.
2. `HOME`, `XDG_CONFIG_HOME`, `APPDATA` and `LOCALAPPDATA` point into a temp folder, so the runner's state does not matter.
3. It writes `overlay.json` there with `enabled: true` on a random port 20000–39999 (`SMOKE_PORT` overrides it).
4. It starts the app and waits up to 60 s (`SMOKE_WAIT`) for `GET /` to answer with the OBS page. The server starts in `OnStartup`, so this proves the window and the webview came up.
5. `GET /events` must send a `state` event within 3 s.
6. The app must still run 3 s later. Then it is killed.

An early exit or a missing answer fails the job and prints the app's log. Linux runs the script under `xvfb-run -a`.

## Linux minimum

GTK and WebKitGTK cannot be linked statically, so the Linux binary is dynamic (P8.1, ADR 019). The v0.1.0 binary needs at most `GLIBC_2.34` and links libgtk-3, libgdk-3, libgdk_pixbuf-2.0, libgio/glib/gobject-2.0, libwebkit2gtk-4.1, libjavascriptcoregtk-4.1 and libsoup-3.0. That gives Debian 12 (glibc 2.36), Ubuntu 22.04 (glibc 2.35) and Fedora 36 or newer.

Building on Ubuntu 24.04 (glibc 2.39) keeps working only while the Go and cgo code use no newer glibc symbol. Two checks guard this:

1. `glibc-max.sh build/bin/rulka 2.34` in the Linux build job lists the offending symbols if the limit is crossed.
2. `linux-compat` runs the real package on `debian:12` and `ubuntu:22.04` with only the runtime libraries installed, which also catches a missing or renamed shared library.

Check a binary by hand (macOS `objdump` reads ELF too): `scripts/release/glibc-max.sh rulka 2.34`.

## Local check

On a Mac, the macOS package can be built and checked without CI:

```bash
scripts/release/build.sh darwin 0.1.0 /tmp/dist
ditto -x -k /tmp/dist/rulka-0.1.0-macos-universal.zip /tmp/x
scripts/release/smoke.sh /tmp/x/rulka-0.1.0-macos-universal/Rulka.app 0.1.0
scripts/release/checksums.sh /tmp/dist
```

`build.sh` runs `wails build -clean`, so it replaces `build/bin/`.

## Unsigned builds

The packages are not signed with an Apple Developer ID or a Windows certificate (owner decision, ADR 019).

* macOS shows that it cannot verify the app on first start; it can be allowed in System Settings → Privacy & Security.
* Windows SmartScreen shows "Windows protected your PC"; "More info" → "Run anyway".

The README (P5.5) explains this to users.
