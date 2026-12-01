# 19. Release builds: unsigned packages from a tag

* **Status:** Accepted
* **Date:** 2026-12-01
* **Authors:** @HardDie

---

## Context

1. P5.4 needs a package per OS on each tag.
2. Owner decisions of 2026-12-01.
   1. The first release is `v0.1.0`.
   2. Builds are unsigned.
   3. No Apple Developer ID, no Windows code signing.
   4. The README (P5.5) explains how to open an unsigned app.
3. CI (P0.5) already builds on Linux, Windows and macOS.
4. The app shows its version in two places.
   1. Windows file info, from `build/windows/info.json`.
   2. macOS `CFBundleShortVersionString`, from `build/darwin/Info.plist`.
   3. Both read `info.productVersion` of `wails.json`.

## Considered options

1. **Unsigned builds, archives only**
   1. Won.
   2. Owner decision; no paid certificates.
   3. One zip or tar.gz per OS, no installer to maintain.
2. **Signed and notarized builds**
   1. Lost: needs paid certificates and secrets in CI.
3. **NSIS installer for Windows**
   1. Lost for now: an unsigned installer meets the same SmartScreen prompt.
   2. A portable `.exe` needs no install step.
   3. `build/windows/installer/` stays; `wails build -nsis` can add it later.
4. **Packaging steps inline in the workflow**
   1. Lost: they could not run locally.
   2. Scripts under `scripts/release/` run in CI and on a laptop.

## Decision

Use options 1 and 4.

1. Workflow `.github/workflows/release.yml`.
   1. Tag `v*`: build, smoke test, publish a GitHub Release.
   2. Branch `release-test/**`: same, but workflow artifacts only.
   3. Only the publish job has `contents: write`.
2. Version.
   1. Tag `vX.Y.Z` gives `X.Y.Z`; other tag shapes fail the build.
   2. A dry run uses `0.0.<run number>`.
   3. `build.sh` writes it to `wails.json` `info.productVersion`.
   4. And links it into `main.AppVersion` by `-ldflags -X`.
   5. `AppVersion` is `dev` in other builds.
   6. `rulka --version` prints it.
3. Packages.
   1. `rulka-<ver>-windows-amd64.zip`: `Rulka.exe`.
   2. `rulka-<ver>-linux-amd64.tar.gz`: `rulka`.
   3. `rulka-<ver>-macos-universal.zip`: `Rulka.app`.
   4. Each has one top folder `rulka-<ver>-<os>-<arch>/`.
   5. That folder also holds `LICENSE` and `NOTICE`.
   6. `SHA256SUMS` lists the three packages.
4. macOS.
   1. `wails build -platform darwin/universal`: amd64 and arm64.
   2. The bundle gets an ad-hoc signature; Apple Silicon needs one.
   3. `ditto` zips it, keeping symlinks and modes.
5. Linux.
   1. Built with `-tags webkit2_41` on Ubuntu 24.04.
   2. It needs GTK 3 and WebKitGTK 4.1 at run time.
6. Smoke test `scripts/release/smoke.sh`, per OS.
   1. `--version` must print the stamped version.
   2. The app starts with a temp config dir.
   3. That dir holds `overlay.json` with the server enabled on a random port.
   4. The OBS page `/` and a `state` event on `/events` must answer.
   5. The app must still run 3 s later; then it is killed.
   6. Linux runs it under `xvfb-run`.
7. Linux minimum (P8.1, owner decision 2026-12-01).
   1. No static build: GTK and WebKitGTK cannot be linked statically.
   2. Minimum: glibc 2.34, GTK 3, WebKitGTK 4.1, libsoup 3.
   3. So Debian 12+, Ubuntu 22.04+, Fedora 36+; the README says so.
   4. `scripts/release/glibc-max.sh <binary> 2.34` runs after the Linux build.
   5. It fails on any `GLIBC_` symbol above 2.34.
   6. Job `linux-compat` smoke tests the package in `debian:12` and `ubuntu:22.04`.
   7. Those containers get runtime packages only.
   8. The publish job needs `linux-compat`.
8. Names (P8.2, owner decision 2026-12-01).
   1. `wails.json` `name`, `outputfilename`, `productName`: `Rulka`.
   2. `build.sh` passes `-o rulka` on Linux: a lower-case binary.
   3. The macOS bundle id becomes `com.wails.rulka`.
   4. v0.1.0 used `rulka_wails` in the package, binary and bundle names.
9. Self-update (P8.4, [ADR 021](021-self-update.md)).
   1. The updater picks packages by the names of §3.
   2. Renaming a package breaks updates from older versions.

## Consequences

### Positive

1. A tag is the whole release step.
2. The smoke test proves the window starts and the OBS page is served.
3. Packaging can be checked locally on a Mac.
4. A tag cannot publish a Linux package that fails on Debian 12 or Ubuntu 22.04.

### Negative and risks

1. macOS Gatekeeper and Windows SmartScreen warn on first start.
2. Users must allow the app by hand (README, P5.5).
3. The Linux binary is tied to WebKitGTK 4.1 distributions.

### Neutral

1. Windows on arm64 and Linux on arm64 get no package.
2. How to cut a release: wiki [Release](../wiki/Release.md).
