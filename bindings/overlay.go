package bindings

import "rulka_wails/internal/overlay"

// OverlayStatusEvent carries every overlay.Status to the window (ADR 015 §6.7).
// frontend/src/lib/backend.ts has the same name.
const OverlayStatusEvent = "overlay:status"

// OverlayStatus is the server's OnStatus: it sends each status change
// to the window as OverlayStatusEvent.
func OverlayStatus(rt Runtime) func(overlay.Status) {
	return func(st overlay.Status) { rt.EventsEmit(OverlayStatusEvent, st) }
}

// Overlay is the Wails binding of the OBS overlay server's live parts
// (ADR 016): status, URL and copy. Enabled and port are part of
// Settings.Save (ADR 017 §7).
type Overlay struct {
	srv *overlay.Server
	rt  Runtime
}

// NewOverlay binds srv; rt copies the URL to the clipboard.
func NewOverlay(srv *overlay.Server, rt Runtime) *Overlay {
	return &Overlay{srv: srv, rt: rt}
}

// Status is the server status.
func (o *Overlay) Status() overlay.Status { return o.srv.Status() }

// URL is the page URL for OBS.
func (o *Overlay) URL() string { return o.srv.Status().URL }

// CopyURL puts the page URL on the clipboard and returns it.
func (o *Overlay) CopyURL() (string, error) {
	u := o.URL()
	return u, o.rt.ClipboardSetText(u)
}
