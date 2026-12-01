package bindings

import (
	"errors"
	"fmt"
	"sync"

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
// (ADR 017 §7.2). Get gives what Go holds; Save applies and writes a
// whole Form in one call, so no edit can undo another (ADR 012's race).
type Settings struct {
	svc   *roulette.Service
	lang  *global.Store
	srv   *overlay.Server
	paths SettingsPaths

	// mu orders Save calls; ov is overlay.json as last applied.
	mu sync.Mutex
	ov overlay.Settings
}

// NewSettings binds the service, the language store and the overlay
// server. ov is the loaded overlay.json; its host is kept as it is.
func NewSettings(svc *roulette.Service, lang *global.Store, srv *overlay.Server, ov overlay.Settings, p SettingsPaths) *Settings {
	return &Settings{svc: svc, lang: lang, srv: srv, paths: p, ov: ov.Valid()}
}

// Get is the form Go holds now.
func (s *Settings) Get() Form {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.formLocked(s.svc.State().Config)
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
