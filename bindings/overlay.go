package bindings

import (
	"errors"
	"fmt"
	"sync"

	"rulka_wails/internal/overlay"
)

// OverlayStatusEvent carries every overlay.Status to the window (ADR 015 §6.7).
// frontend/src/lib/backend.ts has the same name.
const OverlayStatusEvent = "overlay:status"

// OverlayStatus is the server's OnStatus: it sends each status change
// to the window as OverlayStatusEvent.
func OverlayStatus(rt Runtime) func(overlay.Status) {
	return func(st overlay.Status) { rt.EventsEmit(OverlayStatusEvent, st) }
}

// Overlay is the Wails binding of the OBS overlay server (ADR 016).
// Each change is saved to overlay.json at once.
type Overlay struct {
	srv  *overlay.Server
	rt   Runtime
	path string

	// mu orders changes, so the file matches the last one.
	mu       sync.Mutex
	settings overlay.Settings
}

// NewOverlay binds srv. s is the loaded overlay.json at path;
// rt copies the URL to the clipboard.
func NewOverlay(srv *overlay.Server, s overlay.Settings, path string, rt Runtime) *Overlay {
	return &Overlay{srv: srv, rt: rt, path: path, settings: s.Valid()}
}

// Settings is the current overlay.json.
func (o *Overlay) Settings() overlay.Settings {
	o.mu.Lock()
	defer o.mu.Unlock()
	return o.settings
}

// Status is the server status.
func (o *Overlay) Status() overlay.Status { return o.srv.Status() }

// URL is the page URL for OBS.
func (o *Overlay) URL() string { return o.srv.Status().URL }

// SetEnabled is the toggle: save, then start or stop the server.
// A start failure (busy port) is returned and shown in the status;
// the setting stays on, so the next app start tries again.
func (o *Overlay) SetEnabled(on bool) error {
	o.mu.Lock()
	defer o.mu.Unlock()
	o.settings.Enabled = on
	saveErr := o.save()
	var err error
	if on {
		err = o.srv.Start()
	} else {
		err = o.srv.Stop()
	}
	return errors.Join(err, saveErr)
}

// SetPort is the port field. A port outside PortMin..PortMax changes
// nothing. Otherwise the server moves (overlay.Server.SetPort) and
// the port it now has is saved: a busy new port keeps the old one
// while running.
func (o *Overlay) SetPort(port int) error {
	if !overlay.ValidPort(port) {
		return fmt.Errorf("port %d outside %d-%d", port, overlay.PortMin, overlay.PortMax)
	}
	o.mu.Lock()
	defer o.mu.Unlock()
	err := o.srv.SetPort(port)
	o.settings.Port = o.srv.Status().Port
	return errors.Join(err, o.save())
}

// CopyURL puts the page URL on the clipboard and returns it.
func (o *Overlay) CopyURL() (string, error) {
	u := o.URL()
	return u, o.rt.ClipboardSetText(u)
}

func (o *Overlay) save() error {
	if err := overlay.Save(o.path, o.settings); err != nil {
		return fmt.Errorf("save overlay settings: %w", err)
	}
	return nil
}
