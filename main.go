package main

import (
	"embed"
	"fmt"
	"io/fs"
	"log"
	"os"

	"github.com/wailsapp/wails/v2"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/options/assetserver"
)

//go:embed all:frontend/dist
var assets embed.FS

// WindowTitle is the title of the main window.
const WindowTitle = "Rulka Image Roulette"

// AppVersion is stamped at link time by the release build:
// -ldflags "-X main.AppVersion=0.1.0" (scripts/release/build.sh).
var AppVersion = "dev"

// versionArg reports whether the command line only asks for the version.
func versionArg(args []string) bool {
	return len(args) == 2 && (args[1] == "--version" || args[1] == "-version")
}

func main() {
	if versionArg(os.Args) {
		fmt.Println(AppVersion)
		return
	}
	log.Printf("rulka_wails %s", AppVersion)
	paths, err := DefaultPaths()
	if err != nil {
		log.Printf("paths: %v", err)
	}
	page, err := fs.Sub(assets, "frontend/dist")
	if err != nil {
		log.Printf("overlay page: %v", err)
	}
	app := NewApp(paths, page)

	err = wails.Run(&options.App{
		Title:  WindowTitle,
		Width:  1024,
		Height: 768,
		AssetServer: &assetserver.Options{
			Assets:  assets,
			Handler: app.Images,
		},
		BackgroundColour: &options.RGBA{R: 27, G: 38, B: 54, A: 1},
		OnStartup:        app.startup,
		OnShutdown:       app.shutdown,
		Bind: []interface{}{
			app.Roulette,
			app.Settings,
			app.OverlayUI,
		},
	})
	if err != nil {
		println("Error:", err.Error())
	}
}
