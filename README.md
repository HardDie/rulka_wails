# Rulka

A cross-platform port of the "Рулетка картинок" (Image Roulette) module of [Rulka](https://amanwaf.itch.io/rulka) by Amanwaf.
Runs on Windows, Linux and macOS, and shows the roulette in OBS through a Browser Source page.

![The app: the roulette on the left, the Home page on the right](docs/screenshots/home.png)

## Download

Get the latest release from the [Releases page](https://github.com/HardDie/rulka_wails/releases/latest):

| OS | Package |
|----|---------|
| Windows 10/11, x64 | `rulka-<version>-windows-amd64.zip` |
| Linux, x64 | `rulka-<version>-linux-amd64.tar.gz` |
| macOS, Intel and Apple Silicon | `rulka-<version>-macos-universal.zip` |

`SHA256SUMS` on the same page lists the checksums; compare with `sha256sum <file>` (macOS: `shasum -a 256 <file>`).

## Install and first launch

The builds are not signed, so the OS warns on the first start.

**Windows**

1. Unzip and run `Rulka.exe`. No installer.
2. SmartScreen says "Windows protected your PC": click "More info", then "Run anyway".
3. It needs the Microsoft Edge WebView2 runtime, preinstalled on Windows 10/11.

**macOS**

1. Unzip and move `Rulka.app` to Applications.
2. First start: right-click the app → Open → Open.
3. Or open it once, then System Settings → Privacy & Security → "Open Anyway".
4. Or in Terminal: `xattr -dr com.apple.quarantine /Applications/Rulka.app`.

**Linux**

1. Needs glibc 2.34+, GTK 3, WebKitGTK 4.1 and libsoup 3: Debian 12+, Ubuntu 22.04+, Fedora 36+.
   * Debian/Ubuntu: `sudo apt install libgtk-3-0 libwebkit2gtk-4.1-0`.
   * Fedora: `sudo dnf install webkit2gtk4.1`.
2. Unpack: `tar xzf rulka-<version>-linux-amd64.tar.gz`.
3. If needed, `chmod +x rulka`, then run `./rulka`.

## Use

The panel on the right has five pages: Home, Images, Settings, Style and OBS (icons at the top; hover for the name).

1. **Images**: "Load folder" or "Load image" (`.png`, `.jpg`). "Remove" or "Clear" take images off the list; files on disk are not touched.
2. **Home**: "Roll" spins, "Stop" slows it down to a winner. "Delete winner" removes the image on the centre line from the list. "Shuffle" puts new images in the cells.
3. **Settings**: changes show at once; click "Save changes" to keep them. Leaving the page without saving brings the saved values back. A red field shows its allowed range. The UI language (Russian or English) is here too. "Sound files" lets you pick your own MP3, WAV or OGG for each sound; "Reset" brings back the default.

## OBS

1. Open the OBS page, tick "Enabled", click "Save changes". The status turns "Running".
2. Click "Copy URL" (default `http://127.0.0.1:4747/`).
3. In OBS add a Browser Source with that URL and the width and height from the "Size" card: 1920 × 1080 for 16:9, 1440 × 1080 for 4:3, or your own.
4. The page fills the source, so a 16:9 and a 4:3 scene can use the same URL. Tall images look bigger with the roulette turned to 90° or 270° in Settings.
5. If OBS also captures desktop audio, sounds play twice: add `?sound=0` to the URL, or mute one of the two.

The app window and OBS stay in sync. The server listens on this PC only (`127.0.0.1`).

## Settings files

Stored in `Rulka/` under the user config folder: `config.json`, `global.json`, `overlay.json`, `content.json`.

* Windows: `%AppData%\Rulka\`
* macOS: `~/Library/Application Support/Rulka/`
* Linux: `~/.config/Rulka/` (or `$XDG_CONFIG_HOME/Rulka/`)

v0.1.0 used a `rulka_wails/` folder; newer versions do not read it. To keep old settings, copy its files into `Rulka/`.

## Build from source

Needs [mise](https://mise.jdx.dev/); it installs Go, Node and the Wails CLI from `mise.toml`. See [CLAUDE.md](CLAUDE.md) and the [release notes for developers](docs/wiki/Release.md).

```bash
mise install
mise run frontend-deps && mise run test
wails build                 # Linux: wails build -tags webkit2_41 -o rulka
```

## По-русски

Порт модуля «Рулетка картинок» из [Rulka](https://amanwaf.itch.io/rulka) (Amanwaf) для Windows, Linux и macOS, со страницей для OBS.

1. Скачайте архив для своей ОС со [страницы релизов](https://github.com/HardDie/rulka_wails/releases/latest).
2. Сборки не подписаны: Windows — «Подробнее» → «Выполнить в любом случае»; macOS — правый клик → «Открыть».
3. «Картинки»: загрузите папку или файл. «Главная»: «Крутить».
4. OBS: на странице OBS включите, нажмите «Сохранить изменения», скопируйте адрес и добавьте Browser Source с размером из карточки «Размер»: 1920 × 1080 для 16:9 или 1440 × 1080 для 4:3.
5. Звук дважды? Добавьте к адресу `?sound=0`.

## Credits and license

* [Rulka](https://amanwaf.itch.io/rulka) by Amanwaf: the original app. Its sounds, sprites and icons used here are listed in [NOTICE](NOTICE); all rights in them remain with Amanwaf.
* Wine Tahoma font (LGPL 2.1+) and other third-party parts: [NOTICE](NOTICE).
* This project: GPLv3, see [LICENSE](LICENSE).
