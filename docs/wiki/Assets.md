# Assets

Assets under `frontend/src/assets/`. All of them come from Rulka by Amanwaf (see `NOTICE`), except the fonts and `iconStyle`. Sounds were re-encoded to mono MP3.

Only what the work window, the OBS page, the panel's Rulka look and the sounds use is kept (ADR 017 §13.3, ADR 020). `TestAssetsDocMatchesFiles` in `assets_doc_test.go` checks that the table under Files lists exactly the files on disk; `TestAssetsAreReferenced` fails when a file under `frontend/src/assets/` is not referenced by app source.

## Sounds

These are the default clips. A sound with a `config.customSounds[].filePath` plays that file instead, served by Go at `/sound/{id}` (ADR 022, [Settings panel](Settings-Panel)). Volumes come from `config.customSounds[].volume` (see [Spin animation](Spin-Animation)).

| Sound ID | Clip | Played when |
|----------|------|-------------|
| `ARROW_SOUND_IMG` | `arrowImpact` | A cell passes the arrows, once per active arrow |
| `ROLL_MUSIC_IMG` | none (silent) | Spin starts |
| `ROLL_WINNER_IMG` | `rouletteStop` | Winner announced |
| `BACKGROUND_MUSIC_IMG` | `rollMusic` | App start; loops |
| `SOUND_BUTTON_STOP_CLICK_IMG` | `wrongGuess` | Stop button click |

The port has no auto-roll timer since P7.2 (ADR 018), so no timer clips are copied.

## Fonts

Rulka draws its text with Microsoft Tahoma. Microsoft's font may not be redistributed, so it is not copied (ADR 002, `docs/architecture/002-wine-tahoma-font.md`).

| File | Source | License |
|------|--------|---------|
| `fonts/wine-tahoma.ttf` | Wine's Tahoma, `share/wine/fonts/tahoma.ttf` of the Whisky install | LGPL-2.1-or-later |
| `fonts/wine-tahomabd.ttf` | Wine's Tahoma Bold, same folder | LGPL-2.1-or-later |

Wine Tahoma has Tahoma's metrics, so text keeps its size and line breaks. CSS should list `Tahoma` first: Windows users get the real font from their system.

## Files

| File | Rulka name | Size | 9-slice (l b r t) | Used by |
|------|------------|------|-------------------|---------|
| `sounds/arrowImpact.mp3` | AudioClip `arrowImpact` |  |  | Arrow tick (`lib/sound.ts`) |
| `sounds/rollMusic.mp3` | AudioClip `rollMusic` |  |  | Background music (`lib/sound.ts`) |
| `sounds/rouletteStop.mp3` | AudioClip `rouletteStop` |  |  | Winner (`lib/sound.ts`) |
| `sounds/wrongGuess.mp3` | AudioClip `wrongGuess` |  |  | Stop button click (`lib/sound.ts`) |
| `sprites/arrowLeft.png` | Sprite `arrowLeft` | 122×92 |  | Left arrow of the work window |
| `sprites/arrowNew.png` | Sprite `arrowNew` | 133×99 |  | Right arrow of the work window |
| `sprites/commonBorder.png` | Sprite `commonBorder` | 48×48 | 14 14 14 14 | Work window frame, cell borders; panel frame, cards, list rows, invalid fields (`lib/look.ts`) |
| `sprites/contorlWindow.png` | Sprite `contorlWindow` | 100×64 | 14 13 13 13 | Panel buttons, number fields, check boxes, radios (`lib/look.ts`) |
| `sprites/commonBorderBookmark.png` | Sprite `commonBorderBookmark` | 48×48 | 14 12 14 15 | Nav tabs (`lib/look.ts`) |
| `sprites/commonBorderFill.png` | Sprite `commonBorderFill` | 48×48 | 14 14 14 14 | Primary buttons, tinted `#a9af47` (`lib/look.ts`) |
| `sprites/UICheckMark.png` | Sprite `UICheckMark` | 11×11 |  | Check box mark, drawn 2× as a mask (`lib/look.ts`) |
| `icons/iconImageViewer.png` | Sprite `iconImageViewer` | 64×64 |  | Nav button Images (`lib/nav.ts`) |
| `icons/iconSettings.png` | Sprite `iconSettings` | 64×64 |  | Nav button Settings (`lib/nav.ts`) |
| `icons/iconRandomizer.png` | Sprite `iconRandomizer` | 64×64 |  | Nav button Home (`lib/nav.ts`) |
| `icons/iconYoutubeSettings.png` | Sprite `iconYoutubeSettings` | 64×64 |  | Nav button OBS (`lib/nav.ts`) |
| `icons/iconStyle.png` | none, made for the port | 64×64 |  | Nav button Style (`lib/nav.ts`) |

## Not from Rulka

`icons/iconStyle.png`: a paint palette drawn for this project in the style of Rulka's icons (ADR 026). The Switch style uses no image files and no Nintendo assets.

The OBS Studio logo used by v0.1.0 was replaced by `iconYoutubeSettings` (owner, 2026-12-02).

## App icon

`build/appicon.png` is Rulka's own app icon (owner decision 2026-12-01): the 256×256 image of icon group 103 of `Rulka.exe`, scaled 4× nearest-neighbour to 1024×1024, alpha kept. `wails build` makes the macOS `iconfile.icns` from it on every build, and `build/windows/icon.ico` when that file is missing. It is not under `frontend/src/assets/`, so it has no row above; `NOTICE` lists it.
