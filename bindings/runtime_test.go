package bindings

import (
	"context"
	"errors"
	"testing"

	"github.com/wailsapp/wails/v2/pkg/runtime"
)

// Before Start, the Wails runtime drops events and refuses dialogs
// and the clipboard.
// After Start it calls Wails, which needs a real app: not tested here.
func TestWailsRuntimeNotStarted(t *testing.T) {
	var w WailsRuntime
	w.EventsEmit(StateEvent, 1)
	if _, err := w.OpenDirectoryDialog(runtime.OpenDialogOptions{}); !errors.Is(err, ErrNotStarted) {
		t.Errorf("OpenDirectoryDialog err = %v", err)
	}
	if _, err := w.OpenFileDialog(runtime.OpenDialogOptions{}); !errors.Is(err, ErrNotStarted) {
		t.Errorf("OpenFileDialog err = %v", err)
	}
	if err := w.ClipboardSetText("x"); !errors.Is(err, ErrNotStarted) {
		t.Errorf("ClipboardSetText err = %v", err)
	}
	w.Quit()
	ctx := context.Background()
	w.Start(ctx)
	if w.context() != ctx {
		t.Error("Start did not keep the context")
	}
}

var _ Runtime = (*WailsRuntime)(nil)
