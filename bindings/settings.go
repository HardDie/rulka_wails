package bindings

import (
	"errors"
	"fmt"
	"strings"
	"sync"

	"github.com/wailsapp/wails/v2/pkg/runtime"

	"rulka_wails/internal/config"
	"rulka_wails/internal/global"
	"rulka_wails/internal/overlay"
	"rulka_wails/internal/roulette"
)

// OverlayForm is the OBS part of Form: overlay.json without the host.
type OverlayForm struct {
	Enabled bool `json:"enabled"`
	Port    int  `json:"port"`
}

// Form is every saved setting in one value (ADR 017 §7.1).
// frontend/src/lib/form.ts has the same shape.
type Form struct {
	Config   config.Config `json:"config"`
	Language string        `json:"language"`
	Overlay  OverlayForm   `json:"overlay"`
}

// SettingsPaths are the files Save writes.
// global.json is the language store's own path.
type SettingsPaths struct {
	Config  string
	Overlay string
}

// Settings is the Wails binding of the Settings and OBS pages' Save
// (ADR 017 §7.2). Get gives the saved form; Save applies and writes a
// whole Form in one call, so no edit can undo another (ADR 012's race).
// Preview applies a draft config without writing it; Discard goes back
// to the saved one (ADR 024).
type Settings struct {
	rt    Runtime
	svc   *roulette.Service
	lang  *global.Store
	srv   *overlay.Server
	paths SettingsPaths

	// mu orders the calls; ov is overlay.json as last applied;
	// saved is the config last loaded or saved, as config.json holds it.
	mu    sync.Mutex
	ov    overlay.Settings
	saved config.Config
}

// SoundTitle is the title of the sound file picker.
const SoundTitle = "Select Sound"

// NewSettings binds the service, the language store and the overlay
// server. ov is the loaded overlay.json; its host is kept as it is.
// rt opens the sound file picker.
func NewSettings(svc *roulette.Service, lang *global.Store, srv *overlay.Server, ov overlay.Settings, p SettingsPaths, rt Runtime) *Settings {
	return &Settings{rt: rt, svc: svc, lang: lang, srv: srv, paths: p, ov: ov.Valid(), saved: svc.State().Config}
}

// PickSound opens the sound file picker (ADR 022) and returns the chosen
// path, or "" on cancel. It changes nothing: the page puts the path in
// the draft, and Save stores it.
func (s *Settings) PickSound() (string, error) {
	return s.rt.OpenFileDialog(runtime.OpenDialogOptions{
		Title:   SoundTitle,
		Filters: []runtime.FileFilter{soundFilter()},
	})
}

// soundFilter is the sound picker filter: config.SoundExtensions.
func soundFilter() runtime.FileFilter {
	pats := make([]string, len(config.SoundExtensions))
	for i, e := range config.SoundExtensions {
		pats[i] = "*" + e
	}
	return runtime.FileFilter{
		DisplayName: "Sounds (" + strings.Join(pats, ", ") + ")",
		Pattern:     strings.Join(pats, ";"),
	}
}

// SoundLookup is the window's and the OBS server's media.SoundLookup:
// the file the applied config names for a sound.
func SoundLookup(svc *roulette.Service) func(id string) (string, bool) {
	return func(id string) (string, bool) {
		return svc.State().Config.SoundFile(id)
	}
}

// Get is the saved form: a preview is not part of it.
func (s *Settings) Get() Form {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.formLocked(s.saved.Clone())
}

// Preview applies c to the work window and the OBS page while the user
// edits (ADR 024). It is clamped like Save's config; nothing is written,
// and Get still gives the saved form.
func (s *Settings) Preview(c config.Config) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.svc.ApplyConfig(c)
}

// Discard drops a preview: the saved config applies again. It returns
// the saved form.
func (s *Settings) Discard() Form {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.svc.ApplyConfig(s.saved.Clone())
	return s.formLocked(s.saved.Clone())
}

func (s *Settings) formLocked(c config.Config) Form {
	return Form{
		Config:   c,
		Language: s.lang.Language().Code(),
		Overlay:  OverlayForm{Enabled: s.ov.Enabled, Port: s.ov.Port},
	}
}

// Save validates, applies and writes f, then returns the form Go now
// holds (ADR 017 §7.3).
//
//   - Unknown language or a port outside PortMin..PortMax: error, nothing changes.
//   - The config is clamped and applied in one Service.ApplyConfig.
//   - The language is set; the server takes the port, then starts or stops.
//   - A busy port is not an error: it shows in the overlay status.
//   - The saved port is the one the server has.
//   - config.json, global.json and overlay.json are all written.
//
// A write error is returned with the applied form.
func (s *Settings) Save(f Form) (Form, error) {
	lang, err := global.ParseLanguage(f.Language)
	if err != nil {
		return s.Get(), err
	}
	if !overlay.ValidPort(f.Overlay.Port) {
		return s.Get(), fmt.Errorf("port %d outside %d-%d", f.Overlay.Port, overlay.PortMin, overlay.PortMax)
	}
	s.mu.Lock()
	defer s.mu.Unlock()

	c := s.svc.ApplyConfig(f.Config)
	s.saved = c
	langErr := s.lang.SetLanguage(lang)
	s.applyOverlayLocked(f.Overlay)

	var errs []error
	if err := config.Save(s.paths.Config, c); err != nil {
		errs = append(errs, fmt.Errorf("save config: %w", err))
	}
	if langErr != nil {
		errs = append(errs, fmt.Errorf("save language: %w", langErr))
	}
	if err := overlay.Save(s.paths.Overlay, s.ov); err != nil {
		errs = append(errs, fmt.Errorf("save overlay settings: %w", err))
	}
	return s.formLocked(c), errors.Join(errs...)
}

// applyOverlayLocked moves the server to the port, then starts or
// stops it (ADR 015 §6). Server errors show in its status only.
func (s *Settings) applyOverlayLocked(o OverlayForm) {
	_ = s.srv.SetPort(o.Port)
	if o.Enabled {
		_ = s.srv.Start()
	} else {
		_ = s.srv.Stop()
	}
	s.ov.Enabled = o.Enabled
	s.ov.Port = s.srv.Status().Port
}
