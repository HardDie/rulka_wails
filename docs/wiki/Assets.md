# Assets

Assets of Rulka's Image Roulette module, copied into `frontend/src/assets/`. All of them come from Rulka by Amanwaf (see `NOTICE`), except the fonts.

## How they are made

```sh
make re-assets      # scripts/re/assets.sh "$RULKA_DIR"
```

1. `scripts/re/assets.py` dumps every Texture2D, Sprite, AudioClip and Font of Rulka into `re/assets/` and writes `re/assets/index.tsv`.
2. `scripts/re/used-assets.tsv` lists what the port uses, by type and path ID (names repeat in Rulka, path IDs do not).
3. `assets.sh` copies those files. Sprites stay PNG; audio becomes mono MP3 (`ffmpeg -ac 1 -q:a 4`).

The list was built from the module's scene dump (`make re-layout`, see [Layout spec](Layout-Spec)): every Sprite and AudioClip that a component of `ImageRouletteModule`, its cell prefab `ImageCell`, the list row `ContentElementView#1733` or the file button `TextFileButton` references.

### UnityPy notes

* Rulka's MonoBehaviours carry no typetrees. `scripts/re/unity.py` rebuilds them from `Rulka_Data/Managed/*.dll` with TypeTreeGeneratorAPI 0.0.10 (same author as UnityPy).
* That generator has two bugs, patched in `unity.py`: the align flag of the MonoBehaviour header sits on `m_GameObject` instead of `m_Enabled`, and `List<string>` is typed `string` instead of `vector`.
* Audio data lives in `Rulka_Data/sharedassets0.resource`; it must be loaded next to `data.unity3d`.
* The Unity version (2021.3.45f2) is read from the `data.unity3d` header.
* Some sprites are tight-packed: UnityPy's `Sprite.image` crops them to their texture rect (e.g. `iconImageRoulette` comes out 43×45). Unity's Image draws the whole sprite rect, margin included, so `assets.py` pads each sprite back to `m_Rect` at `m_RD.textureRectOffset`. Without it the tab icons and the save icon render too large.

## Sounds

Rulka plays sounds by ID. The module's `AudioStore` binds each ID to a default clip; a user may replace it in the customization tab.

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
| `icons/ENOn.png` | Sprite `ENOn` | `sharedassets0.assets` #295 | 64×64 |  | SettingsWindow/ENToggle (main menu, outside the module; port: CustomizationWindowPrefab, ADR 013) |
| `icons/RUOn.png` | Sprite `RUOn` | `sharedassets0.assets` #416 | 64×64 |  | SettingsWindow/RUToggle (main menu, outside the module; port: CustomizationWindowPrefab, ADR 013) |
| `icons/allowDuplicatesNew.png` | Sprite `allowDuplicatesNew` | `sharedassets0.assets` #466 | 64×64 |  | CustomizationWindowPrefab/ImageCustomizationPart/Viewport/Mask/Content/SpriteElementEditor/SpriteSample; CustomizationWindowPrefab/ImageCustomizationPart/Viewport/Mask/Content/SpriteElementEditor (3)/SpriteSample (+3) |
| `icons/buttonRegenerate.png` | Sprite `buttonRegenerate` | `sharedassets0.assets` #518 | 64×64 |  | MainWindow/RegenerateButton |
| `icons/buttonRemoveElement.png` | Sprite `buttonRemoveElement` | `sharedassets0.assets` #390 | 63×64 |  | ContentViewerWindow/ClearButton |
| `icons/cellModeAlternate.png` | Sprite `cellModeAlternate` | `sharedassets0.assets` #381 | 64×64 |  | MainWindow/CellsModeSwitcher |
| `icons/cellModeDefault.png` | Sprite `cellModeDefault` | `sharedassets0.assets` #489 | 64×64 |  | MainWindow/CellsModeSwitcher |
| `icons/cellModeHidden.png` | Sprite `cellModeHidden` | `sharedassets0.assets` #526 | 64×64 |  | MainWindow/CellsModeSwitcher |
| `icons/changeDirection.png` | Sprite `changeDirection` | `sharedassets0.assets` #321 | 64×64 |  | MainWindow/SwitchDireciton |
| `icons/filtrationOff.png` | Sprite `filtrationOff` | `sharedassets0.assets` #403 | 64×64 |  | MainWindow/ToggleFiltration; MainWindow/ToggleFiltration/Background |
| `icons/filtrationOn.png` | Sprite `filtrationOn` | `sharedassets0.assets` #428 | 64×64 |  | MainWindow/ToggleFiltration |
| `icons/fontColor.png` | Sprite `fontColor` | `sharedassets0.assets` #522 | 64×64 |  | CustomizationWindowPrefab/ImageCustomizationPart/Viewport/Mask/Content/SpriteElementEditor/TextColor; CustomizationWindowPrefab/ImageCustomizationPart/Viewport/Mask/Content/SpriteElementEditor (3)/TextColor (+1) |
| `icons/fontSize.png` | Sprite `fontSize` | `sharedassets0.assets` #368 | 64×64 |  | CustomizationWindowPrefab/ImageCustomizationPart/Viewport/Mask/Content/SpriteElementEditor/LoadFont; CustomizationWindowPrefab/ImageCustomizationPart/Viewport/Mask/Content/SpriteElementEditor (3)/LoadFont (+3) |
| `icons/forwardDirection.png` | Sprite `forwardDirection` | `sharedassets0.assets` #507 | 64×64 |  | MainWindow/Period/StartTimerBackward; MainWindow/TriggerTimer/StartTimerBackward |
| `icons/iconCustomization.png` | Sprite `iconCustomization` | `sharedassets0.assets` #363 | 64×64 |  | ControlPanel/TabController/TabMask/CustomizationTab/TabIcon |
| `icons/iconImageRoulette.png` | Sprite `iconImageRoulette` | `sharedassets0.assets` #342 | 64×64 |  | ControlPanel/TabController/TabMask/MainTab/TabIcon |
| `icons/iconImageViewer.png` | Sprite `iconImageViewer` | `sharedassets0.assets` #525 | 64×64 |  | ControlPanel/TabController/TabMask/Tab1/TabIcon |
| `icons/iconKinamania.png` | Sprite `iconKinamania` | `sharedassets0.assets` #308 | 64×64 |  | ControlPanel/TabController/TabMask/Tab3/TabIcon |
| `icons/iconLineEditor.png` | Sprite `iconLineEditor` | `sharedassets0.assets` #323 | 64×64 |  | ControlPanel/TabController/TabMask/Tab2/TabIcon |
| `icons/iconLog.png` | Sprite `iconLog` | `sharedassets0.assets` #407 | 64×64 |  | ControlPanel/TabController/TabMask/Tab4/TabIcon |
| `icons/iconViewersCount.png` | Sprite `iconViewersCount` | `sharedassets0.assets` #408 | 64×64 |  | Not in the module (Rulka: viewers-count widget). Port: Tab2/TabIcon (ADR 016) |
| `icons/imageFillFull.png` | Sprite `imageFillFull` | `sharedassets0.assets` #446 | 64×64 |  | MainWindow/ImageFillSwitcher |
| `icons/imageFillNative.png` | Sprite `imageFillNative` | `sharedassets0.assets` #479 | 64×64 |  | MainWindow/ImageFillSwitcher; MainWindow/ImageFillSwitcher/Background |
| `icons/imageFillPreserve.png` | Sprite `imageFillPreserve` | `sharedassets0.assets` #318 | 64×64 |  | MainWindow/ImageFillSwitcher |
| `icons/innerColor.png` | Sprite `innerColor` | `sharedassets0.assets` #345 | 64×64 |  | CustomizationWindowPrefab/ImageCustomizationPart/Viewport/Mask/Content/SpriteElementEditor/InnerColor; CustomizationWindowPrefab/ImageCustomizationPart/Viewport/Mask/Content/SpriteElementEditor (3)/InnerColor (+5) |
| `icons/leftArrowOff.png` | Sprite `leftArrowOff` | `sharedassets0.assets` #474 | 64×64 |  | CustomizationWindowPrefab/ImageCustomizationPart/Viewport/Mask/Content/SpriteElementEditor/InnerColor/Border; CustomizationWindowPrefab/ImageCustomizationPart/Viewport/Mask/Content/SpriteElementEditor/OuterColor/Border (+8) |
| `icons/leftArrowOn.png` | Sprite `leftArrowOn` | `sharedassets0.assets` #481 | 64×64 |  | CustomizationWindowPrefab/ImageCustomizationPart/Viewport/Mask/Content/SpriteElementEditor (5)/LeftArrowToggle |
| `icons/loadButton.png` | Sprite `loadButton` | `sharedassets0.assets` #424 | 64×64 |  | CustomizationWindowPrefab/LoadTheme; TextFileButton/LoadButton |
| `icons/loadImage.png` | Sprite `loadImage` | `sharedassets0.assets` #377 | 64×64 |  | MainWindow/OpenFileButton; ContentViewerWindow/OpenFileButton (+5) |
| `icons/makeFavoriteOff.png` | Sprite `makeFavoriteOff` | `sharedassets0.assets` #371 | 63×64 |  | TextFileButton/MakeFavoriteButton |
| `icons/makeFavoriteOn.png` | Sprite `makeFavoriteOn` | `sharedassets0.assets` #459 | 63×64 |  | TextFileButton/MakeFavoriteButton |
| `icons/modeAllRandom.png` | Sprite `modeAllRandom` | `sharedassets0.assets` #433 | 64×64 |  | MainWindow/RandomMode; MainWindow/RandomMode/Background |
| `icons/modeRandomList.png` | Sprite `modeRandomList` | `sharedassets0.assets` #528 | 64×64 |  | MainWindow/RandomMode |
| `icons/modeRandomUniqueList.png` | Sprite `modeRandomUniqueList` | `sharedassets0.assets` #309 | 64×64 |  | MainWindow/RandomMode |
| `icons/modeUniqueScreen.png` | Sprite `modeUniqueScreen` | `sharedassets0.assets` #461 | 64×64 |  | MainWindow/RandomMode |
| `icons/openFolder.png` | Sprite `openFolder` | `sharedassets0.assets` #336 | 64×64 |  | MainWindow/OpenFolderButton; ContentViewerWindow/SaveFileButton |
| `icons/openSound.png` | Sprite `openSound` | `sharedassets0.assets` #296 | 64×64 |  | CustomizationWindowPrefab/AudioCustomizationPart/Viewport/Mask/Content/BACKGROUND_MUSIC/LoadButton; CustomizationWindowPrefab/AudioCustomizationPart/Viewport/Mask/Content/ARROW_SOUND/LoadButton (+4) |
| `icons/outerColor.png` | Sprite `outerColor` | `sharedassets0.assets` #389 | 64×64 | 9 11 9 11 | CustomizationWindowPrefab/ImageCustomizationPart/Viewport/Mask/Content/SpriteElementEditor/OuterColor; CustomizationWindowPrefab/ImageCustomizationPart/Viewport/Mask/Content/SpriteElementEditor (3)/OuterColor (+1) |
| `icons/pause.png` | Sprite `pause` | `sharedassets0.assets` #312 | 64×64 |  | MainWindow/StopButton; MainWindow/Period/StopTimer (+1) |
| `icons/pauseButton.png` | Sprite `pauseButton` | `sharedassets0.assets` #510 | 64×64 |  | MainWindow/Period; MainWindow/TriggerTimer |
| `icons/remove.png` | Sprite `remove` | `sharedassets0.assets` #366 | 37×37 |  | ContentElementView/RemoveButton |
| `icons/removeSelectedElement.png` | Sprite `removeSelectedElement` | `sharedassets0.assets` #480 | 64×64 |  | MainWindow/DeleteCurrentElementButton |
| `icons/removeSound.png` | Sprite `removeSound` | `sharedassets0.assets` #303 | 64×64 |  | CustomizationWindowPrefab/DefaultTheme; CustomizationWindowPrefab/ImageCustomizationPart/Viewport/Mask/Content/SpriteElementEditor/ClearButton (+11) |
| `icons/revertedDirection.png` | Sprite `revertedDirection` | `sharedassets0.assets` #306 | 64×64 |  | MainWindow/Period/StartTimerBackward; MainWindow/TriggerTimer/StartTimerBackward |
| `icons/rightArrowOn.png` | Sprite `rightArrowOn` | `sharedassets0.assets` #492 | 64×64 |  | CustomizationWindowPrefab/ImageCustomizationPart/Viewport/Mask/Content/SpriteElementEditor (6)/RightArrowToggle |
| `icons/rollButton.png` | Sprite `rollButton` | `sharedassets0.assets` #430 | 64×64 |  | MainWindow/RollButton; MainWindow/Period (+15) |
| `icons/saveButton.png` | Sprite `saveButton` | `sharedassets0.assets` #330 | 64×64 |  | ContentViewerWindow/SaveButton; CustomizationWindowPrefab/SaveTheme (+1) |
| `icons/saveSettingsIcon.png` | Sprite `saveSettingsIcon` | `sharedassets0.assets` #493 | 64×64 |  | SaveButton/Icon |
| `icons/saveTxt.png` | Sprite `saveTxt` | `sharedassets0.assets` #365 | 64×64 |  | Not in the module. Was ObsWindow/CopyUrl (ADR 016); unused since P6.6, goes in P6.7 |
| `icons/stop.png` | Sprite `stop` | `sharedassets0.assets` #442 | 64×64 |  | CustomizationWindowPrefab/AudioCustomizationPart/Viewport/Mask/Content/BACKGROUND_MUSIC; CustomizationWindowPrefab/AudioCustomizationPart/Viewport/Mask/Content/ARROW_SOUND (+4) |
| `icons/textColor.png` | Sprite `textColor` | `sharedassets0.assets` #364 | 64×64 |  | CustomizationWindowPrefab/ImageCustomizationPart/Viewport/Mask/Content/SpriteElementEditor (5)/TextColor; CustomizationWindowPrefab/ImageCustomizationPart/Viewport/Mask/Content/SpriteElementEditor (6)/TextColor |
| `icons/usersOff.png` | Sprite `usersOff` | `sharedassets0.assets` #294 | 64×64 |  | Not in the module. Was ObsWindow/ObsToggle, off (ADR 016); unused since P6.6, goes in P6.7 |
| `icons/usersOn.png` | Sprite `usersOn` | `sharedassets0.assets` #383 | 64×64 |  | Not in the module. Was ObsWindow/ObsToggle, on (ADR 016); unused since P6.6, goes in P6.7 |
| `sounds/arrowImpact.mp3` | AudioClip `arrowImpact` | `sharedassets0.assets` #270 |  |  | CustomizationWindowPrefab/AudioCustomizationPart/Viewport/Mask/Content/ARROW_SOUND |
| `sounds/buttonClick.mp3` | AudioClip `buttonClick` | `sharedassets0.assets` #274 |  |  | CustomizationWindowPrefab/AudioCustomizationPart/Viewport/Mask/Content/BUTTON_CLICK |
| `sounds/rollMusic.mp3` | AudioClip `rollMusic` | `sharedassets0.assets` #273 |  |  | CustomizationWindowPrefab/AudioCustomizationPart/Viewport/Mask/Content/BACKGROUND_MUSIC |
| `sounds/rouletteStop.mp3` | AudioClip `rouletteStop` | `sharedassets0.assets` #278 |  |  | CustomizationWindowPrefab/AudioCustomizationPart/Viewport/Mask/Content/ROLL_WINNER |
| `sounds/timerStart.mp3` | AudioClip `timerStart` | `sharedassets0.assets` #263 |  |  | GlobalConfig.commonClips (timer fallback) |
| `sounds/timerStop.mp3` | AudioClip `timerStop` | `sharedassets0.assets` #264 |  |  | GlobalConfig.commonClips (timer fallback) |
| `sounds/wrongGuess.mp3` | AudioClip `wrongGuess` | `sharedassets0.assets` #268 |  |  | CustomizationWindowPrefab/AudioCustomizationPart/Viewport/Mask/Content/STOP_BUTTON_CLICK |
| `sprites/arrowLeft.png` | Sprite `arrowLeft` | `sharedassets0.assets` #350 | 122×92 |  | WorkWindow/ArrowLeft; CustomizationWindowPrefab/ImageCustomizationPart/Viewport/Mask/Content/SpriteElementEditor (5) |
| `sprites/arrowNew.png` | Sprite `arrowNew` | `sharedassets0.assets` #410 | 133×99 |  | WorkWindow/ArrowRight; CustomizationWindowPrefab/ImageCustomizationPart/Viewport/Mask/Content/SpriteElementEditor (6) |
| `sprites/cellBorder.png` | Sprite `cellBorder` | `sharedassets0.assets` #326 | 1002×192 | 25 19 25 20 | ImageCell/View/CellBorder |
| `sprites/commonBorder.png` | Sprite `commonBorder` | `sharedassets0.assets` #527 | 48×48 | 14 14 14 14 | WorkWindow/View/Border; SaveButton/Border (+7) |
| `sprites/commonBorderBookmark.png` | Sprite `commonBorderBookmark` | `sharedassets0.assets` #353 | 48×48 | 14 12 14 15 | ControlPanel/TabController/TabMask/MainTab; ControlPanel/TabController/TabMask/Tab1 (+4) |
| `sprites/contorlWindow.png` | Sprite `contorlWindow` | `sharedassets0.assets` #411 | 100×64 | 14 13 13 13 | MainWindow/Period/Border; MainWindow/Period/Border/Content/Days (+28) |
| `sprites/digitsOff.png` | Sprite `digitsOff` | `sharedassets0.assets` #406 | 64×64 |  | MainWindow/CellsModeSwitcher/Background |
| `sprites/handle.png` | Sprite `handle` | `sharedassets0.assets` #322 | 30×30 |  | CustomizationWindowPrefab/AudioCustomizationPart/Viewport/Mask/Content/BACKGROUND_MUSIC/VolumeSlider/Handle Slide Area/Handle; CustomizationWindowPrefab/AudioCustomizationPart/Viewport/Mask/Content/ARROW_SOUND/VolumeSlider/Handle Slide Area/Handle (+4) |
| `sprites/InputFieldBackground.png` | Sprite `InputFieldBackground` | `sharedassets0.assets` #284 | 32×32 | 10 10 10 10 | CustomizationWindowPrefab/ImageCustomizationPart/Viewport/Mask/Content/SpriteElementEditor/SpritePath; CustomizationWindowPrefab/ImageCustomizationPart/Viewport/Mask/Content/SpriteElementEditor (3)/SpritePath (+9) |
| `sprites/sliderFill.png` | Sprite `sliderFill` | `sharedassets0.assets` #359 | 16×16 | 2 2 2 2 | ContentViewerWindow/StoreWindow/Scrollbar/Sliding Area/Handle; CustomizationWindowPrefab/ImageCustomizationPart/SpritesScrollbar/Sliding Area/Handle (+1) |
| `sprites/sliderfillGreen.png` | Sprite `sliderfillGreen` | `sharedassets0.assets` #339 | 16×16 | 2 2 2 2 | ContentViewerWindow/Viewer/EditorBlock/ContentViewer/Scrollbar |
| `sprites/sliderShell.png` | Sprite `sliderShell` | `sharedassets0.assets` #378 | 16×16 | 2 4 2 2 | ContentViewerWindow/StoreWindow/Scrollbar; CustomizationWindowPrefab/ImageCustomizationPart/SpritesScrollbar (+13) |
| `sprites/sliderShellGreen.png` | Sprite `sliderShellGreen` | `sharedassets0.assets` #385 | 16×16 | 2 2 2 2 | ContentViewerWindow/Viewer/EditorBlock/ContentViewer/Scrollbar/Sliding Area/Handle |
