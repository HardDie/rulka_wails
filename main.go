package main

import (
	"embed"
	"log"

	"github.com/wailsapp/wails/v2"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/options/assetserver"
)

//go:embed all:frontend/dist
var assets embed.FS

// WindowTitle is the title of the main window.
const WindowTitle = "Rulka Image Roulette"

func main() {
	paths, err := DefaultPaths()
	if err != nil {
		log.Printf("paths: %v", err)
	}
	app := NewApp(paths)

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
			app.Global,
		},
	})
	if err != nil {
		println("Error:", err.Error())
	}
}
