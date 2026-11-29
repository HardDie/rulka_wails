// Package bindings exposes internal/roulette to the Wails frontend.
//
// Methods are thin: each one calls the service. State reaches the
// frontend as StateEvent; State() gives the first snapshot.
package bindings

import (
	"errors"
	"os"
	"strings"

	"github.com/wailsapp/wails/v2/pkg/runtime"

	"rulka_wails/internal/config"
	"rulka_wails/internal/content"
	"rulka_wails/internal/roulette"
)

// StateEvent carries every new roulette.State to the frontend.
// frontend/src/lib/backend.ts has the same name.
const StateEvent = "roulette:state"

// Dialog titles, as in Rulka's AssetsLoader.
const (
	FolderTitle = "Select Folder"
	FileTitle   = "Select Image"
)

// Forward sends every state change to the frontend as StateEvent.
// Call the returned cancel on shutdown.
func Forward(svc *roulette.Service, rt Runtime) (cancel func()) {
	return svc.Subscribe(roulette.Func(func(st roulette.State) {
		rt.EventsEmit(StateEvent, st)
	}))
}

// LoadResult is the outcome of a picker.
type LoadResult struct {
	// Cancelled: the picker was closed; the list is now empty.
	Cancelled bool `json:"cancelled"`
	// Busy: a load was running; nothing changed (Rulka ignores it).
	Busy bool `json:"busy"`
	// Skipped lists files that failed to decode.
	Skipped []string `json:"skipped"`
}

// Roulette is the Wails binding of the roulette service.
type Roulette struct {
	svc *roulette.Service
	rt  Runtime
}

// NewRoulette binds svc; rt opens the pickers.
func NewRoulette(svc *roulette.Service, rt Runtime) *Roulette {
	return &Roulette{svc: svc, rt: rt}
}

// State is the current state.
func (r *Roulette) State() roulette.State { return r.svc.State() }

// OpenFolder is "Open folder": pick a folder, load every image in it.
func (r *Roulette) OpenFolder() (LoadResult, error) {
	return r.pick(r.rt.OpenDirectoryDialog, runtime.OpenDialogOptions{Title: FolderTitle},
		func(dir string) ([]error, error) { return r.svc.LoadFolder(dir) })
}

// OpenFile is "Open file": pick one image; it becomes the list.
func (r *Roulette) OpenFile() (LoadResult, error) {
	o := runtime.OpenDialogOptions{
		Title:   FileTitle,
		Filters: []runtime.FileFilter{imageFilter()},
	}
	return r.pick(r.rt.OpenFileDialog, o,
		func(path string) ([]error, error) { return nil, r.svc.LoadFile(path) })
}

// pick opens a picker in the last folder, then loads the choice.
// Like Rulka, a cancelled picker empties the list.
func (r *Roulette) pick(
	open func(runtime.OpenDialogOptions) (string, error),
	o runtime.OpenDialogOptions,
	load func(string) ([]error, error),
) (LoadResult, error) {
	st := r.svc.State()
	if st.Loading {
		return LoadResult{Busy: true, Skipped: []string{}}, nil
	}
	o.DefaultDirectory = existingDir(st.LastFolder)
	path, err := open(o)
	if err != nil {
		return LoadResult{Skipped: []string{}}, err
	}
	if path == "" {
		r.svc.Clear()
		return LoadResult{Cancelled: true, Skipped: []string{}}, nil
	}
	skipped, err := load(path)
	res := LoadResult{Busy: errors.Is(err, roulette.ErrBusy), Skipped: messages(skipped)}
	if res.Busy {
		err = nil
	}
	return res, err
}

// Remove is a row's remove button.
func (r *Roulette) Remove(index int) error { return r.svc.Remove(index) }

// Clear is the Clear button.
func (r *Roulette) Clear() { r.svc.Clear() }

// Regenerate is the Regenerate button.
func (r *Roulette) Regenerate() { r.svc.Regenerate() }

// Spin is the Roll button; false if ignored.
func (r *Roulette) Spin() bool { return r.svc.Spin() }

// Stop is the Stop button; false if ignored.
func (r *Roulette) Stop() bool { return r.svc.Stop() }

// DeleteWinner removes the central cell's image; nil if there is none.
func (r *Roulette) DeleteWinner() *roulette.Entry {
	e, ok := r.svc.DeleteWinner()
	if !ok {
		return nil
	}
	return &e
}

// ToggleCover is a click on a Closed-mode cell; false if ignored.
func (r *Roulette) ToggleCover(cell int) bool { return r.svc.ToggleCover(cell) }

// UpdateConfig applies the settings panel's config; it is not saved.
func (r *Roulette) UpdateConfig(c config.Config) { r.svc.UpdateConfig(c) }

// Rotate is the rotate button (+90°).
func (r *Roulette) Rotate() { r.svc.Rotate() }

// SetCellCount is the "Cell count" field.
func (r *Roulette) SetCellCount(n int) { r.svc.SetCellCount(n) }

// SaveConfig is the Save button.
func (r *Roulette) SaveConfig() error { return r.svc.SaveConfig() }

// imageFilter is the file picker filter: png and jpg.
func imageFilter() runtime.FileFilter {
	pats := make([]string, len(content.Extensions))
	for i, e := range content.Extensions {
		pats[i] = "*" + e
	}
	return runtime.FileFilter{
		DisplayName: "Images (" + strings.Join(pats, ", ") + ")",
		Pattern:     strings.Join(pats, ";"),
	}
}

// existingDir is dir if it is still a folder, else "" (the OS default).
func existingDir(dir string) string {
	if dir == "" {
		return ""
	}
	if fi, err := os.Stat(dir); err != nil || !fi.IsDir() {
		return ""
	}
	return dir
}

func messages(errs []error) []string {
	out := make([]string, len(errs))
	for i, e := range errs {
		out[i] = e.Error()
	}
	return out
}
