# Reverse engineering

How we read the original Rulka. Raw output goes to `re/`, which is git-ignored and must never be committed. Findings are written up on the other wiki pages.

## Source

Rulka is a Unity build with the Mono backend. Under Whisky on macOS it lives at:

```
~/Library/Containers/com.isaacmarovitz.Whisky/Bottles/3A0817B3-B52C-49B3-BEF2-659CBE97148A/drive_c/Rulka/
```

| What | Where |
|------|-------|
| Game code | `Rulka_Data/Managed/Assembly-CSharp.dll` |
| Assets | `Rulka_Data/data.unity3d`, `Rulka_Data/sharedassets0.resource` |
| Strings | `Rulka_Data/LocalizationRU.xml`, `LocalizationEN.xml` |

`make re-code` runs both steps below. Set `RULKA_DIR` when Rulka is somewhere else.

## Code: ILSpy

`scripts/re/decompile.sh <Rulka dir>` finds `*Data/Managed` and runs `ilspycmd -p` on `Assembly-CSharp.dll`. The result is a C# project in `re/src/Assembly-CSharp/`, one file per top-level type.

Requirements:

```sh
brew install dotnet
dotnet tool install -g ilspycmd      # tested with 11.2.0
```

`DOTNET_ROOT` defaults to `/opt/homebrew/opt/dotnet/libexec`; `ILSPYCMD` overrides the tool path. `EXTRA_DLLS="Foo.dll Bar.dll"` decompiles more assemblies from the same folder.

## Code: REA

[REA](https://github.com/morluto/rea) reads .NET metadata itself, without ILSpy and without loading the target code. We use its CLI as a cross-check of the ILSpy output:

```sh
scripts/re/check-rea.sh <Rulka dir>
```

The script runs `npx rea-agents@6.10.1 inspect-managed-members` on the DLL, saves the result as `re/rea-members.json`, and `scripts/re/compare_types.py` compares REA's top-level types with ILSpy's files. On 2026-11-29 both gave the same 383 types (690 type rows including nested and compiler-generated ones).

REA needs Node 22.23.4+, 24.22.1+ or 26.12.1+.

### REA as an MCP server

To use REA from Claude Code as MCP tools, register it once, from a folder outside this repo:

```sh
cd ~ && npx rea-agents setup
```

Pick Claude Code. Setup edits `~/.claude.json` (it writes a backup next to it) and installs a skill into `~/.claude/skills/`. Restart Claude Code afterwards. `npx rea-agents doctor` then shows the registration as healthy.

REA 6.10.1 does not list `ilspycmd` among its providers in `doctor`; its managed-code tools (`inspect-managed-members`, `compare-managed-members`, `import-managed-reconstruction`) are built in. Readable C# still comes from ILSpy.

## Assets

REA does not read Unity asset bundles. Assets are extracted with UnityPy; see [Assets](Assets).

## App icon

The Unity data has no player icon texture: Unity writes the Windows app icon only into `Rulka.exe`'s PE resources. `make re-appicon` runs `scripts/re/appicon.py` (venv Python, `-I`), which reads the exe as plain bytes (it is never run), walks the resource tree to the first `RT_GROUP_ICON` (group 103, nine images from 16 to 256 px, all 32-bit BMP with alpha), takes the 256 × 256 image and scales it 4× nearest-neighbour to the 1024 × 1024 `build/appicon.png` Wails wants. The icon is pixel art, so nearest-neighbour keeps its edges; transparency is kept. See [Assets](Assets#app-icon).

## Rules

* Run Python on game files with `-I`: the bundles are not ours.
* Copy into `frontend/src/assets/` only what the port uses, and list each file in `NOTICE`.
