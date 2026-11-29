# P1. Reverse engineering

Goal: every fact needed to clone the Image Roulette, written down.

All raw dumps go to `re/` (git-ignored).
Findings go to `docs/wiki/`.

| ID | Sub-step | Status |
|----|----------|--------|
| P1.1 | Decompile code | Done |
| P1.2 | Extract assets | Done |
| P1.3 | Layout and style spec | Done |
| P1.4 | Config model and storage | Done |
| P1.5 | Reference captures | Done |
| P1.6 | Mechanics notes | Done |
| P1.7 | Strings | Done |

## P1.1. REA setup and decompile code

1. Goal: REA works, and readable C# of `Assembly-CSharp.dll` is in `re/src/`.
2. Inputs:
   1. Source app path from `CLAUDE.md` §5.
   2. REA: <https://github.com/morluto/rea>.
   3. `FourSoulsRepo/tools/reverse/decompile.sh` as the fallback template.
3. Outputs:
   1. REA installed for Claude Code (`npx rea-agents setup`).
      1. Run from a folder outside this repo.
      2. `rea doctor` shows the `ilspycmd` provider ready.
   2. REA opens `Assembly-CSharp.dll` and exports the image module classes.
   3. `scripts/re/decompile.sh <game dir>` as the no-MCP fallback.
      1. Finds `*Data/Managed` under the game dir.
      2. `DOTNET_ROOT` defaults to `/opt/homebrew/opt/dotnet/libexec`.
      3. Runs `ilspycmd -p -r <Managed> -o re/src/<dll>`.
   4. `docs/wiki/Reverse-Engineering.md`: REA setup, the fallback, how to rerun.
4. Tests: script exits 0 and `ImageRoulette.cs` exists under `re/src/`.
5. Done when: REA and the script give the same classes.
6. Note: `rea setup` for Claude Code is left to the owner.
   1. It edits `~/.claude.json`; see `Reverse-Engineering.md`.
   2. REA's CLI did the cross-check: 383 types on both sides.

## P1.2. Extract assets

1. Goal: sprites, sounds, fonts of the Image Roulette module.
2. Inputs:
   1. P1.1.
   2. `FourSoulsRepo/tools/reverse/sounds.sh` and `sounds.py` as templates.
3. Outputs:
   1. `scripts/re/assets.sh <game dir>` + `scripts/re/assets.py`.
      1. UnityPy 1.25.4 in `re/.venv`, created on the first run.
      2. Python always with `-I`.
      3. Reads `data.unity3d` and `sharedassets0.resource`.
      4. Unity version from the bundle header or `Rulka.exe`.
      5. Writes `Texture2D`/`Sprite` as PNG, `AudioClip` as WAV, `Font` as TTF.
      6. Writes `re/assets/index.tsv`: type, name, path ID, out file.
      7. `ffmpeg` turns used WAV clips into mono MP3.
   2. Full dump in `re/assets/`.
   3. Used assets copied to `frontend/src/assets/`.
      1. `sounds/`: spin tick, stop, win, click.
      2. `icons/`: toolbar and panel buttons.
      3. `sprites/`: arrows, cell frame, mark, backgrounds.
      4. `fonts/`: fonts used by the module.
   4. `docs/wiki/Assets.md`: asset name, source path, where used.
   5. `NOTICE`: each copied asset, its Rulka name, credit to Amanwaf.
4. Tests: a Go test checks every file in `Assets.md` exists.
5. Done when: each asset referenced by the module scene is listed.

## P1.3. Layout and style spec

1. Goal: exact positions, sizes, colors of the module UI.
2. Inputs: P1.2 (scene and prefab dump).
3. Outputs:
   1. `scripts/re/layout.py`: UnityPy typetree dump of the module.
      1. GameObject tree, `RectTransform`, `Image`, `TextMeshProUGUI`.
      2. Output: `re/layout/image-roulette.json`.
   2. `docs/wiki/Layout-Spec.md`, written from that dump.
      1. Reference resolution of the Canvas Scaler.
      2. RectTransform of each element: anchors, pivot, position, size.
      3. Colors as hex, with alpha.
      4. Font family, size, weight per text element.
      5. Element tree of the module screen.
      6. Mapping rule: Unity units to CSS pixels.
4. Tests: none; P5.2 checks it visually.
5. Done when: P3.1 can build the screen from this file alone.

## P1.4. Config model and storage

1. Goal: the full settings model with defaults and limits.
2. Inputs: P1.1.
3. Outputs: `docs/wiki/Config.md`.
   1. Fields of `RouletteConfig`, `ModuleConfig`, `ImageParameters`, `ArrowConfig`, `ContentSize`.
   2. Defaults (`cellWidth` 1200, `cellHeight` 200, `moveSpeed` 800, …).
   3. Clamps (`CellWidth` ≥ 100, `CellHeight` ≥ 30).
   4. UI ranges from configurators (padding max 1000/500, …).
   5. Where Rulka saves config and the file format.
4. Tests: none.
5. Done when: every field used by the image module is listed.

## P1.5. Reference captures

1. Goal: ground-truth visuals of the original.
2. Inputs: Rulka running under Whisky.
3. Outputs: `docs/wiki/images/ref-*.png` and one short spin video.
   1. Idle module, empty list.
   2. Idle with 10 images.
   3. Mid-spin and stopped on a winner.
   4. Settings panel open.
   5. Each `ImageFill` mode.
   6. Each rotation: 90° idle, spin and winner; 180° and 270° idle.
4. Tests: `captures_doc_test.go` checks the wiki list matches the images.
5. Done when: P5.2 has a reference for each state.
6. Note: captured by an agent with computer use.
   1. List and how-to: `docs/wiki/Reference-Captures.md`.
   2. `make re-capture` sets up test images and the wrapper app.
   3. The spin video is not captured; no screen recorder.

## P1.6. Mechanics notes

1. Goal: precise behavior of the spin and the content list.
2. Inputs: P1.1.
3. Outputs: `docs/wiki/Mechanics.md`.
   1. Spin motion: speed, acceleration, `evenMoveTimer`, deceleration.
   2. How the winner is picked and where the strip stops.
   3. `RouletteRandomMode`: FullRandom, RandomOnScreen, RandomList, CycledRandomList.
   4. `ContentFiller`: fill, reset, delete element.
   5. Delete winner flow (`DeleteWinnerRelatedContent`).
   6. Cell modes: Default, Alternate, Closed, RepeatEven.
   7. `ImageFill`: NativeSize, PreserveAspect, Full, with padding.
   8. Arrows and mark: count, placement, `arrowsPresence`.
   9. Sounds: which event plays which clip.
   10. Image loading: folder, single file, formats, filtering.
4. Tests: none.
5. Done when: P2 sub-steps can be coded from it.

## P1.7. Strings

1. Goal: RU and EN UI strings of the module.
2. Inputs: `LocalizationRU.xml`, `LocalizationEN.xml`.
3. Outputs: `frontend/src/i18n/ru.json`, `en.json`.
   1. Only keys the module uses.
   2. Original key names kept.
4. Tests: Vitest checks both files have the same keys.
5. Done when: all module labels and tooltips are covered.
