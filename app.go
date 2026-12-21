package main

import (
	"context"
	"io/fs"
	"log"
	"net/http"
	"os"
	"sync"
	"time"

	"rulka_wails/bindings"
	"rulka_wails/internal/config"
	"rulka_wails/internal/content"
	"rulka_wails/internal/global"
	"rulka_wails/internal/media"
	"rulka_wails/internal/overlay"
	"rulka_wails/internal/platform"
	"rulka_wails/internal/roulette"
	"rulka_wails/internal/update"
)

// systemLocale is the OS language tag; the first start takes the UI
// language from it (P8.6). Tests replace it.
var systemLocale = platform.Locale

// Paths are the files the app keeps between runs (ADR 003, 004, 013, 015).
type Paths struct {
	Config  string
	Content string
	Global  string
	Overlay string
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
	o, err := overlay.DefaultPath()
	if err != nil {
		return Paths{}, err
	}
	return Paths{Config: c, Content: s, Global: g, Overlay: o}, nil
}

// App is the Wails application root: the service and its bindings.
type App struct {
	svc      *roulette.Service
	rt       bindings.Runtime
	wails    *bindings.WailsRuntime
	cancel   func()
	Roulette *bindings.Roulette
	// Settings is the one Save of the Settings and OBS pages (ADR 017 §7).
	Settings *bindings.Settings
	// OverlayUI binds the OBS page's status, URL and copy (ADR 016).
	OverlayUI *bindings.Overlay
	// Images serves media.Prefix{id}; with Sounds it is Media.
	Images http.Handler
	// Sounds serves media.SoundPrefix{id}, the user's sound files (ADR 022).
	Sounds http.Handler
	// Media is the Wails AssetServer Handler: Images and Sounds.
	Media http.Handler
	// Overlay is the OBS page server (ADR 015); it shares Images.
	Overlay         *overlay.Server
	overlaySettings overlay.Settings
	// Update binds the self-updater (ADR 021).
	Update  *bindings.Update
	updater *update.Updater
	// quit closes the window; launch starts a program. Tests replace them.
	quit   func()
	launch func(path string, args []string) error
	// relaunch is the new app to start after shutdown, set by Restart.
	mu       sync.Mutex
	relaunch string
}

// NewApp loads the config, the last folder, the global and overlay
// settings and builds the service.
// page is the frontend build for the overlay server; it may be nil.
// Broken files fall back to defaults and are logged.
func NewApp(p Paths, page fs.FS) *App {
	w := &bindings.WailsRuntime{}
	a := newApp(p, w, page)
	a.wails = w
	a.quit = w.Quit
	return a
}

func newApp(p Paths, rt bindings.Runtime, page fs.FS) *App {
	cfg, err := config.Load(p.Config)
	if err != nil {
		log.Printf("config: %v", err)
	}
	st, err := content.LoadState(p.Content)
	if err != nil {
		log.Printf("content state: %v", err)
	}
	gs, err := global.Open(p.Global, global.FromLocale(systemLocale()))
	if err != nil {
		log.Printf("global config: %v", err)
	}
	ov, err := overlay.Load(p.Overlay)
	if err != nil {
		log.Printf("overlay settings: %v", err)
	}
	svc := roulette.New(roulette.Options{
		Config:      cfg,
		LastFolder:  st.LastFolder,
		SaveContent: func(s content.State) error { return content.SaveState(p.Content, s) },
	})
	images := media.Handler(func(id int) (string, bool) {
		e, ok := svc.Entry(id)
		return e.Path, ok
	})
	sounds := media.SoundHandler(bindings.SoundLookup(svc))
	srv := overlay.New(overlay.Options{
		Host:     ov.Host,
		Port:     ov.Port,
		Images:   images,
		Sounds:   sounds,
		Page:     page,
		Source:   svc,
		OnStatus: bindings.OverlayStatus(rt),
		Logf:     log.Printf,
	})
	exe, err := platform.Executable()
	if err != nil {
		log.Printf("executable: %v", err)
	}
	up := &update.Updater{
		Current: AppVersion,
		GOOS:    platform.GOOS,
		GOARCH:  platform.GOARCH,
		Exe:     exe,
		Client:  &update.Client{},
	}
	a := &App{
		svc:      svc,
		rt:       rt,
		Roulette: bindings.NewRoulette(svc, rt),
		Settings: bindings.NewSettings(svc, gs, srv, ov,
			bindings.SettingsPaths{Config: p.Config, Overlay: p.Overlay}, rt),
		OverlayUI:       bindings.NewOverlay(srv, rt),
		Images:          images,
		Sounds:          sounds,
		Media:           mediaMux(images, sounds),
		Overlay:         srv,
		overlaySettings: ov,
		updater:         up,
		quit:            func() {},
		launch:          platform.Launch,
	}
	a.Update = bindings.NewUpdate(bindings.UpdateOptions{
		Version: AppVersion,
		Updater: up,
		Runtime: rt,
		Quit:    a.quitAndLaunch,
	})
	return a
}

// mediaMux sends media.Prefix to images and media.SoundPrefix to sounds.
func mediaMux(images, sounds http.Handler) http.Handler {
	mux := http.NewServeMux()
	mux.Handle(media.Prefix, images)
	mux.Handle(media.SoundPrefix, sounds)
	return mux
}

// quitAndLaunch is the updater's Quit: remember the new app, then quit.
// shutdown starts it once the OBS port is free.
func (a *App) quitAndLaunch(path string) {
	a.mu.Lock()
	a.relaunch = path
	a.mu.Unlock()
	a.quit()
}

// startRelaunch starts the new app after an update, with the same
// arguments. A failure is only logged: the window is already gone.
func (a *App) startRelaunch() {
	a.mu.Lock()
	path := a.relaunch
	a.mu.Unlock()
	if path == "" {
		return
	}
	if err := a.launch(path, os.Args[1:]); err != nil {
		log.Printf("update: start %s: %v", path, err)
	}
}

// cleanupUpdate removes the old app an update left. On Windows the old
// exe may still be closing, so it retries for a few seconds.
func (a *App) cleanupUpdate(tries int, wait time.Duration) {
	if !update.IsRelease(a.updater.Current) {
		return
	}
	var err error
	for i := 0; i < tries; i++ {
		if err = a.updater.Cleanup(); err == nil {
			return
		}
		time.Sleep(wait)
	}
	log.Printf("update cleanup: %v", err)
}

// startup is OnStartup: start the runtime, push state changes,
// start the overlay server if enabled. Its failure is logged only.
func (a *App) startup(ctx context.Context) {
	if a.wails != nil {
		a.wails.Start(ctx)
	}
	a.attach()
	go a.cleanupUpdate(10, time.Second)
	if a.overlaySettings.Enabled {
		if err := a.Overlay.Start(); err != nil {
			log.Printf("overlay: %v", err)
		}
	}
}

func (a *App) attach() {
	a.cancel = bindings.Forward(a.svc, a.rt)
}

// shutdown is OnShutdown: stop events, the overlay server and the
// spin timer; then start the updated app, if Restart asked for it.
// The last folder is already saved after every load.
func (a *App) shutdown(context.Context) {
	if a.cancel != nil {
		a.cancel()
	}
	if err := a.Overlay.Stop(); err != nil {
		log.Printf("overlay stop: %v", err)
	}
	a.svc.Close()
	a.startRelaunch()
}
