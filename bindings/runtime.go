package bindings

import (
	"context"
	"errors"
	"sync"

	"github.com/wailsapp/wails/v2/pkg/runtime"
)

// Runtime is the part of the Wails runtime the bindings use.
// Tests pass a fake; the app passes a WailsRuntime.
type Runtime interface {
	EventsEmit(name string, data ...any)
	// OpenDirectoryDialog returns "" and no error on cancel.
	OpenDirectoryDialog(runtime.OpenDialogOptions) (string, error)
	// OpenFileDialog returns "" and no error on cancel.
	OpenFileDialog(runtime.OpenDialogOptions) (string, error)
	// ClipboardSetText puts text on the system clipboard.
	ClipboardSetText(text string) error
}

// ErrNotStarted reports a dialog call before Start.
var ErrNotStarted = errors.New("bindings: Wails runtime not started")

// WailsRuntime is Runtime on the Wails context given to Start.
// Before Start, events are dropped and dialogs fail.
type WailsRuntime struct {
	mu  sync.RWMutex
	ctx context.Context
}

// Start sets the context from OnStartup.
func (w *WailsRuntime) Start(ctx context.Context) {
	w.mu.Lock()
	defer w.mu.Unlock()
	w.ctx = ctx
}

func (w *WailsRuntime) context() context.Context {
	w.mu.RLock()
	defer w.mu.RUnlock()
	return w.ctx
}

// EventsEmit is runtime.EventsEmit.
func (w *WailsRuntime) EventsEmit(name string, data ...any) {
	if ctx := w.context(); ctx != nil {
		runtime.EventsEmit(ctx, name, data...)
	}
}

// OpenDirectoryDialog is runtime.OpenDirectoryDialog.
func (w *WailsRuntime) OpenDirectoryDialog(o runtime.OpenDialogOptions) (string, error) {
	ctx := w.context()
	if ctx == nil {
		return "", ErrNotStarted
	}
	return runtime.OpenDirectoryDialog(ctx, o)
}

// OpenFileDialog is runtime.OpenFileDialog.
func (w *WailsRuntime) OpenFileDialog(o runtime.OpenDialogOptions) (string, error) {
	ctx := w.context()
	if ctx == nil {
		return "", ErrNotStarted
	}
	return runtime.OpenFileDialog(ctx, o)
}

// ClipboardSetText is runtime.ClipboardSetText.
func (w *WailsRuntime) ClipboardSetText(text string) error {
	ctx := w.context()
	if ctx == nil {
		return ErrNotStarted
	}
	return runtime.ClipboardSetText(ctx, text)
}

// Quit is runtime.Quit: it closes the window and runs OnShutdown.
// Before Start it does nothing.
func (w *WailsRuntime) Quit() {
	if ctx := w.context(); ctx != nil {
		runtime.Quit(ctx)
	}
}
