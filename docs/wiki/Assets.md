# Assets

Assets of Rulka's Image Roulette module, copied into `frontend/src/assets/`. All of them come from Rulka by Amanwaf (see `NOTICE`), except the fonts.

## How they are made

```sh
make re-assets      # scripts/re/assets.sh "$RULKA_DIR"
```

1. `scripts/re/assets.py` dumps every Texture2D, Sprite, AudioClip and Font of Rulka into `re/assets/` and writes `re/assets/index.tsv`.
2. `scripts/re/used-assets.tsv` lists what the port uses, by type and path ID (names repeat in Rulka, path IDs do not).
3. `assets.sh` copies those files. Sprites stay PNG; audio becomes mono MP3 (`ffmpeg -ac 1 -q:a 4`).

The list was built from the module's scene dump (`make re-layout`, see [Layout spec](Layout-Spec)): every Sprite and AudioClip that a component of `ImageRouletteModule`, its cell prefab `ImageCell`, the list row `ContentElementView#1733` or the file button `TextFileButton` references. Since P6.7 (ADR 017 §13.3) only what the work window, the OBS page and the sounds use is kept: the panel's icons and sprites went with Rulka's panel. `TestAssetsAreReferenced` in `assets_doc_test.go` fails when a file under `frontend/src/assets/` is not referenced by app source.

### UnityPy notes

* Rulka's MonoBehaviours carry no typetrees. `scripts/re/unity.py` rebuilds them from `Rulka_Data/Managed/*.dll` with TypeTreeGeneratorAPI 0.0.10 (same author as UnityPy).
* That generator has two bugs, patched in `unity.py`: the align flag of the MonoBehaviour header sits on `m_GameObject` instead of `m_Enabled`, and `List<string>` is typed `string` instead of `vector`.
* Audio data lives in `Rulka_Data/sharedassets0.resource`; it must be loaded next to `data.unity3d`.
* The Unity version (2021.3.45f2) is read from the `data.unity3d` header.
* Some sprites are tight-packed: UnityPy's `Sprite.image` crops them to their texture rect (e.g. `iconImageRoulette` comes out 43×45). Unity's Image draws the whole sprite rect, margin included, so `assets.py` pads each sprite back to `m_Rect` at `m_RD.textureRectOffset`. Without it the tab icons and the save icon render too large.

## Sounds

Rulka plays sounds by ID. The module's `AudioStore` binds each ID to a default clip; a user may replace it in the customization tab. The port plays only the default clips: own sound files are removed (ADR 017 §12).

| Sound ID | Default clip | Played when |
|----------|--------------|-------------|
| `ARROW_SOUND_IMG` | `arrowImpact` | A cell passes the arrows (`RouletteArrow.Trigger`) |
| `ROLL_MUSIC_IMG` | none (silent) | Spin starts (`Roulette.Roll`) |
| `ROLL_WINNER_IMG` | `rouletteStop` | Winner announced (`Roulette.AnnounceWinner`) |
| `BACKGROUND_MUSIC_IMG` | `rollMusic` | Module shown; loops (`GameModule.PlayMusic`) |
| `SOUND_BUTTON_STOP_CLICK_IMG` | `wrongGuess` | Stop button click (`ClickSound`) |
| `SOUND_TIMER_STOP_IMG` | `buttonClick` | Listed in the store; no component plays this ID |

Timers fall back to common clips (`GlobalConfig.commonClips`) when their own IDs are not loaded:

| Common ID | Clip | Played when |
|-----------|------|-------------|
| `ButtonClick` | `buttonClick` | Timer pause (`CustomTimer.StartTimer` while running) |
| `TimerStart` | `timerStart` | Timer starts |
| `TimerStop` | `timerStop` | Timer ends by itself |

## Fonts

Rulka renders all module text with the TextMeshPro asset `TAHOMA SDF`, made from Microsoft Tahoma (`re/assets/fonts/tahoma.ttf`, signed by Microsoft). Microsoft's font may not be redistributed, so it is not copied (ADR 002, `docs/architecture/002-wine-tahoma-font.md`).

| File | Source | License |
|------|--------|---------|
| `fonts/wine-tahoma.ttf` | Wine's Tahoma, `share/wine/fonts/tahoma.ttf` of the Whisky install | LGPL-2.1-or-later |
| `fonts/wine-tahomabd.ttf` | Wine's Tahoma Bold, same folder | LGPL-2.1-or-later |

Wine Tahoma has Tahoma's metrics, so text keeps its size and line breaks. CSS should list `Tahoma` first: Windows users get the real font from their system.

## Files

| File | Rulka name | Source | Size | 9-slice (l b r t) | Used by |
|------|------------|--------|------|-------------------|---------|
| `sounds/arrowImpact.mp3` | AudioClip `arrowImpact` | `sharedassets0.assets` #270 |  |  | CustomizationWindowPrefab/AudioCustomizationPart/Viewport/Mask/Content/ARROW_SOUND |
| `sounds/buttonClick.mp3` | AudioClip `buttonClick` | `sharedassets0.assets` #274 |  |  | CustomizationWindowPrefab/AudioCustomizationPart/Viewport/Mask/Content/BUTTON_CLICK |
| `sounds/rollMusic.mp3` | AudioClip `rollMusic` | `sharedassets0.assets` #273 |  |  | CustomizationWindowPrefab/AudioCustomizationPart/Viewport/Mask/Content/BACKGROUND_MUSIC |
| `sounds/rouletteStop.mp3` | AudioClip `rouletteStop` | `sharedassets0.assets` #278 |  |  | CustomizationWindowPrefab/AudioCustomizationPart/Viewport/Mask/Content/ROLL_WINNER |
| `sounds/timerStart.mp3` | AudioClip `timerStart` | `sharedassets0.assets` #263 |  |  | GlobalConfig.commonClips (timer fallback) |
| `sounds/timerStop.mp3` | AudioClip `timerStop` | `sharedassets0.assets` #264 |  |  | GlobalConfig.commonClips (timer fallback) |
| `sounds/wrongGuess.mp3` | AudioClip `wrongGuess` | `sharedassets0.assets` #268 |  |  | CustomizationWindowPrefab/AudioCustomizationPart/Viewport/Mask/Content/STOP_BUTTON_CLICK |
| `sprites/arrowLeft.png` | Sprite `arrowLeft` | `sharedassets0.assets` #350 | 122×92 |  | WorkWindow/ArrowLeft; CustomizationWindowPrefab/ImageCustomizationPart/Viewport/Mask/Content/SpriteElementEditor (5) |
| `sprites/arrowNew.png` | Sprite `arrowNew` | `sharedassets0.assets` #410 | 133×99 |  | WorkWindow/ArrowRight; CustomizationWindowPrefab/ImageCustomizationPart/Viewport/Mask/Content/SpriteElementEditor (6) |
| `sprites/commonBorder.png` | Sprite `commonBorder` | `sharedassets0.assets` #527 | 48×48 | 14 14 14 14 | WorkWindow/View/Border; SaveButton/Border (+7) |
