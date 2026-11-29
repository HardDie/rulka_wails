package main

import (
	"context"
	"log"
	"net/http"

	"rulka_wails/bindings"
	"rulka_wails/internal/config"
	"rulka_wails/internal/content"
	"rulka_wails/internal/global"
	"rulka_wails/internal/media"
	"rulka_wails/internal/roulette"
)

// Paths are the files the app keeps between runs (ADR 003, 004, 013).
type Paths struct {
	Config  string
	Content string
	Global  string
}

// DefaultPaths are the files under os.UserConfigDir.
func DefaultPaths() (Paths, error) {
	c, err := config.DefaultPath()
	if err != nil {
		return Paths{}, err
	}
	s, err := content.DefaultStatePath()
	if err != nil {
		return Paths{}, err
	}
	g, err := global.DefaultPath()
	if err != nil {
		return Paths{}, err
	}
	return Paths{Config: c, Content: s, Global: g}, nil
}

// App is the Wails application root: the service and its bindings.
type App struct {
	svc      *roulette.Service
	rt       bindings.Runtime
	wails    *bindings.WailsRuntime
	cancel   func()
	Roulette *bindings.Roulette
	Global   *bindings.Global
	// Images serves media.Prefix{id} through the Wails AssetServer.
	Images http.Handler
}

// NewApp loads the config, the last folder and the global settings
// and builds the service.
// Broken files fall back to defaults and are logged.
func NewApp(p Paths) *App {
	w := &bindings.WailsRuntime{}
	a := newApp(p, w)
	a.wails = w
	return a
}

func newApp(p Paths, rt bindings.Runtime) *App {
	cfg, err := config.Load(p.Config)
	if err != nil {
		log.Printf("config: %v", err)
	}
	st, err := content.LoadState(p.Content)
	if err != nil {
		log.Printf("content state: %v", err)
	}
	gs, err := global.Open(p.Global)
	if err != nil {
		log.Printf("global config: %v", err)
	}
	svc := roulette.New(roulette.Options{
		Config:      cfg,
		LastFolder:  st.LastFolder,
		SaveConfig:  func(c config.Config) error { return config.Save(p.Config, c) },
		SaveContent: func(s content.State) error { return content.SaveState(p.Content, s) },
	})
	return &App{
		svc:      svc,
		rt:       rt,
		Roulette: bindings.NewRoulette(svc, rt),
		Global:   bindings.NewGlobal(gs),
		Images: media.Handler(func(id int) (string, bool) {
			e, ok := svc.Entry(id)
			return e.Path, ok
		}),
	}
}

// startup is OnStartup: start the runtime, push state changes.
func (a *App) startup(ctx context.Context) {
	if a.wails != nil {
		a.wails.Start(ctx)
	}
	a.attach()
}

func (a *App) attach() {
	a.cancel = bindings.Forward(a.svc, a.rt)
}

// shutdown is OnShutdown: stop events and the spin timer.
// The last folder is already saved after every load.
func (a *App) shutdown(context.Context) {
	if a.cancel != nil {
		a.cancel()
	}
	a.svc.Close()
}
