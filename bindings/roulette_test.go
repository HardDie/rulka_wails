package bindings

import (
	"errors"
	"image"
	"image/png"
	"os"
	"path/filepath"
	"sync"
	"testing"

	"github.com/wailsapp/wails/v2/pkg/runtime"

	"rulka_wails/internal/config"
	"rulka_wails/internal/content"
	"rulka_wails/internal/random"
	"rulka_wails/internal/roulette"
)

// fakeRuntime records events and dialog calls; dialogs are scripted.
type fakeRuntime struct {
	mu     sync.Mutex
	events []roulette.State
	names  []string
	opts   []runtime.OpenDialogOptions
	// onEmit, if set, runs inside EventsEmit (inside OnChange).
	onEmit func(roulette.State)
	dir    func(runtime.OpenDialogOptions) (string, error)
	file   func(runtime.OpenDialogOptions) (string, error)
}

func (f *fakeRuntime) EventsEmit(name string, data ...any) {
	if len(data) != 1 {
		panic("want one payload")
	}
	st := data[0].(roulette.State)
	f.mu.Lock()
	f.names = append(f.names, name)
	f.events = append(f.events, st)
	hook := f.onEmit
	f.mu.Unlock()
	if hook != nil {
		hook(st)
	}
}

func (f *fakeRuntime) record(o runtime.OpenDialogOptions) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.opts = append(f.opts, o)
}

func (f *fakeRuntime) OpenDirectoryDialog(o runtime.OpenDialogOptions) (string, error) {
	f.record(o)
	return f.dir(o)
}

func (f *fakeRuntime) OpenFileDialog(o runtime.OpenDialogOptions) (string, error) {
	f.record(o)
	return f.file(o)
}

func (f *fakeRuntime) ClipboardSetText(string) error { return nil }

func (f *fakeRuntime) lastOpts() runtime.OpenDialogOptions {
	f.mu.Lock()
	defer f.mu.Unlock()
	return f.opts[len(f.opts)-1]
}

func (f *fakeRuntime) dialogs() int {
	f.mu.Lock()
	defer f.mu.Unlock()
	return len(f.opts)
}

func (f *fakeRuntime) lastEvent() roulette.State {
	f.mu.Lock()
	defer f.mu.Unlock()
	return f.events[len(f.events)-1]
}

func returns(path string, err error) func(runtime.OpenDialogOptions) (string, error) {
	return func(runtime.OpenDialogOptions) (string, error) { return path, err }
}

func writePNG(t *testing.T, path string) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatal(err)
	}
	f, err := os.Create(path)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	if err := png.Encode(f, image.NewRGBA(image.Rect(0, 0, 4, 2))); err != nil {
		t.Fatal(err)
	}
}

// folder makes a.png, b.png, sub/c.png and a broken bad.png.
func folder(t *testing.T) string {
	dir := t.TempDir()
	for _, n := range []string{"a.png", "b.png", filepath.Join("sub", "c.png")} {
		writePNG(t, filepath.Join(dir, n))
	}
	if err := os.WriteFile(filepath.Join(dir, "bad.png"), []byte("nope"), 0o644); err != nil {
		t.Fatal(err)
	}
	return dir
}

type env struct {
	svc       *roulette.Service
	rt        *fakeRuntime
	r         *Roulette
	cfgPath   string
	statePath string
}

// newEnv wires a real service to temp files, as app.go does.
func newEnv(t *testing.T, last string) *env {
	t.Helper()
	home := t.TempDir()
	e := &env{
		rt:        &fakeRuntime{},
		cfgPath:   filepath.Join(home, config.AppDir, config.FileName),
		statePath: filepath.Join(home, content.AppDir, content.StateFile),
	}
	e.svc = roulette.New(roulette.Options{
		Config:      config.Default(),
		LastFolder:  last,
		RNG:         random.NewRNG(7),
		SaveConfig:  func(c config.Config) error { return config.Save(e.cfgPath, c) },
		SaveContent: func(st content.State) error { return content.SaveState(e.statePath, st) },
	})
	t.Cleanup(e.svc.Close)
	t.Cleanup(Forward(e.svc, e.rt))
	e.r = NewRoulette(e.svc, e.rt)
	return e
}

func TestForward(t *testing.T) {
	e := newEnv(t, "")
	e.r.Regenerate()
	e.r.Rotate()
	if len(e.rt.names) != 2 || e.rt.names[0] != StateEvent || e.rt.names[1] != StateEvent {
		t.Fatalf("events %v", e.rt.names)
	}
	if e.rt.events[0].Version >= e.rt.events[1].Version {
		t.Error("versions out of order")
	}
	if got := e.r.State(); got.Version != e.rt.lastEvent().Version || got.Config.StartRotation != 90 {
		t.Errorf("State() version %d rotation %v", got.Version, got.Config.StartRotation)
	}

	svc := roulette.New(roulette.Options{Config: config.Default()})
	rt := &fakeRuntime{}
	cancel := Forward(svc, rt)
	cancel()
	svc.Clear()
	if len(rt.events) != 0 {
		t.Errorf("events after cancel: %d", len(rt.events))
	}
}

func TestOpenFolder(t *testing.T) {
	dir := folder(t)
	e := newEnv(t, "")
	e.rt.dir = returns(dir, nil)
	res, err := e.r.OpenFolder()
	if err != nil || res.Cancelled || res.Busy || len(res.Skipped) != 1 {
		t.Fatalf("OpenFolder = %+v, %v", res, err)
	}
	if o := e.rt.lastOpts(); o.Title != FolderTitle || o.DefaultDirectory != "" {
		t.Errorf("first dialog %+v", o)
	}
	st := e.rt.lastEvent()
	if len(st.Items) != 3 || st.LastFolder != dir || st.Loading {
		t.Fatalf("state: %d items, folder %q, loading %v", len(st.Items), st.LastFolder, st.Loading)
	}
	if ls, err := content.LoadState(e.statePath); err != nil || ls.LastFolder != dir {
		t.Errorf("saved last folder %+v, %v", ls, err)
	}

	// The next picker opens in the last folder.
	other := t.TempDir()
	writePNG(t, filepath.Join(other, "z.png"))
	e.rt.dir = returns(other, nil)
	if _, err := e.r.OpenFolder(); err != nil {
		t.Fatal(err)
	}
	if o := e.rt.lastOpts(); o.DefaultDirectory != dir {
		t.Errorf("dialog dir %q, want %q", o.DefaultDirectory, dir)
	}
	if st := e.r.State(); len(st.Items) != 1 || st.Items[0].Name != "z" {
		t.Errorf("items %+v", st.Items)
	}
}

func TestOpenFolderCancelClears(t *testing.T) {
	dir := folder(t)
	e := newEnv(t, "")
	e.rt.dir = returns(dir, nil)
	if _, err := e.r.OpenFolder(); err != nil {
		t.Fatal(err)
	}
	e.rt.dir = returns("", nil)
	res, err := e.r.OpenFolder()
	if err != nil || !res.Cancelled || res.Skipped == nil {
		t.Fatalf("cancel = %+v, %v", res, err)
	}
	st := e.rt.lastEvent()
	if len(st.Items) != 0 || st.LastFolder != dir {
		t.Errorf("after cancel: %d items, folder %q", len(st.Items), st.LastFolder)
	}
	for _, c := range st.Strip.Cells {
		if c.Item != 0 {
			t.Fatalf("cell shows %d after cancel", c.Item)
		}
	}
}

func TestOpenDialogError(t *testing.T) {
	dir := folder(t)
	e := newEnv(t, "")
	e.rt.dir = returns(dir, nil)
	if _, err := e.r.OpenFolder(); err != nil {
		t.Fatal(err)
	}
	boom := errors.New("boom")
	e.rt.dir = returns("", boom)
	if _, err := e.r.OpenFolder(); !errors.Is(err, boom) {
		t.Fatalf("err = %v", err)
	}
	if n := len(e.r.State().Items); n != 3 {
		t.Errorf("dialog error changed the list: %d items", n)
	}
}

func TestOpenFolderMissing(t *testing.T) {
	e := newEnv(t, filepath.Join(t.TempDir(), "gone"))
	e.rt.dir = returns(filepath.Join(t.TempDir(), "also-gone"), nil)
	if _, err := e.r.OpenFolder(); err == nil {
		t.Fatal("no error for a missing folder")
	}
	if o := e.rt.lastOpts(); o.DefaultDirectory != "" {
		t.Errorf("dialog opened in missing folder %q", o.DefaultDirectory)
	}
}

func TestOpenFile(t *testing.T) {
	dir := folder(t)
	e := newEnv(t, dir)
	path := filepath.Join(dir, "sub", "c.png")
	e.rt.file = returns(path, nil)
	res, err := e.r.OpenFile()
	if err != nil || res.Cancelled || res.Busy || len(res.Skipped) != 0 {
		t.Fatalf("OpenFile = %+v, %v", res, err)
	}
	o := e.rt.lastOpts()
	if o.Title != FileTitle || o.DefaultDirectory != dir {
		t.Errorf("dialog %+v", o)
	}
	if len(o.Filters) != 1 || o.Filters[0].Pattern != "*.png;*.jpg" ||
		o.Filters[0].DisplayName != "Images (*.png, *.jpg)" {
		t.Errorf("filters %+v", o.Filters)
	}
	st := e.r.State()
	if len(st.Items) != 1 || st.Items[0].Name != "c" || st.LastFolder != filepath.Join(dir, "sub") {
		t.Errorf("items %+v, folder %q", st.Items, st.LastFolder)
	}

	e.rt.file = returns(filepath.Join(dir, "bad.png"), nil)
	if _, err := e.r.OpenFile(); err == nil {
		t.Error("no error for a broken file")
	}
	e.rt.file = returns("", nil)
	if res, _ := e.r.OpenFile(); !res.Cancelled {
		t.Error("file cancel not reported")
	}
}

func TestExistingDir(t *testing.T) {
	dir := t.TempDir()
	file := filepath.Join(dir, "f.png")
	writePNG(t, file)
	for in, want := range map[string]string{"": "", dir: dir, file: "", filepath.Join(dir, "x"): ""} {
		if got := existingDir(in); got != want {
			t.Errorf("existingDir(%q) = %q, want %q", in, got, want)
		}
	}
}

// TestBusy holds a load open inside its Loading event, then picks again.
func TestBusy(t *testing.T) {
	dir := folder(t)
	e := newEnv(t, "")
	loading := make(chan struct{})
	release := make(chan struct{})
	var once sync.Once
	e.rt.onEmit = func(st roulette.State) {
		if st.Loading {
			once.Do(func() {
				close(loading)
				<-release
			})
		}
	}
	// Picker B is open before load A starts; it returns after.
	bOpen := make(chan struct{})
	bGo := make(chan struct{})
	e.rt.file = func(runtime.OpenDialogOptions) (string, error) {
		close(bOpen)
		<-bGo
		return filepath.Join(dir, "a.png"), nil
	}
	type out struct {
		res LoadResult
		err error
	}
	bDone := make(chan out)
	go func() {
		res, err := e.r.OpenFile()
		bDone <- out{res, err}
	}()
	<-bOpen

	e.rt.dir = returns(dir, nil)
	aDone := make(chan out)
	go func() {
		res, err := e.r.OpenFolder()
		aDone <- out{res, err}
	}()
	<-loading

	// A picker asked for during a load does not open.
	calls := e.rt.dialogs()
	res, err := e.r.OpenFolder()
	if err != nil || !res.Busy || e.rt.dialogs() != calls {
		t.Errorf("during load: %+v, %v, dialogs %d → %d", res, err, calls, e.rt.dialogs())
	}
	// A picker that was open when the load started is ignored too.
	close(bGo)
	b := <-bDone
	if b.err != nil || !b.res.Busy {
		t.Errorf("picker B = %+v, %v", b.res, b.err)
	}

	close(release)
	a := <-aDone
	if a.err != nil || a.res.Busy || len(e.r.State().Items) != 3 {
		t.Errorf("load A = %+v, %v; %d items", a.res, a.err, len(e.r.State().Items))
	}
}

func TestActions(t *testing.T) {
	dir := folder(t)
	e := newEnv(t, "")
	c := e.r.State().Config
	c.RandomMode = config.FullRandom // every cell gets an image
	e.r.UpdateConfig(c)
	e.rt.dir = returns(dir, nil)
	if _, err := e.r.OpenFolder(); err != nil {
		t.Fatal(err)
	}
	if err := e.r.Remove(0); err != nil || len(e.r.State().Items) != 2 {
		t.Fatalf("Remove: %v", err)
	}
	if err := e.r.Remove(5); !errors.Is(err, content.ErrIndex) {
		t.Errorf("Remove(5) = %v", err)
	}
	if !e.r.Spin() || !e.r.State().Spinning {
		t.Error("Spin")
	}
	if !e.r.Stop() {
		t.Error("Stop")
	}
	// Mid-spin, the central cell still has content.
	if w := e.r.DeleteWinner(); w == nil || w.ID == 0 {
		t.Errorf("DeleteWinner = %+v", w)
	}
	e.r.Clear()
	if w := e.r.DeleteWinner(); w != nil {
		t.Errorf("DeleteWinner on empty cells = %+v", w)
	}
	if e.r.ToggleCover(2) {
		t.Error("ToggleCover in Default mode")
	}

	c = e.r.State().Config
	c.CellMode = config.CellClosed
	c.CellGap = 20
	e.r.UpdateConfig(c)
	if st := e.r.State(); st.Config.CellGap != 20 || st.Spinning {
		t.Errorf("UpdateConfig: gap %v spinning %v", st.Config.CellGap, st.Spinning)
	}
	if !e.r.ToggleCover(2) {
		t.Error("ToggleCover in Closed mode")
	}
	e.r.SetCellCount(3)
	if n := e.r.State().Layout.Count; n != 3 {
		t.Errorf("SetCellCount: count %d", n)
	}
	e.r.Rotate()
	if r := e.r.State().Config.StartRotation; r != 90 {
		t.Errorf("Rotate: %v", r)
	}
	if err := e.r.SaveConfig(); err != nil {
		t.Fatal(err)
	}
	disk, err := config.Load(e.cfgPath)
	if err != nil || disk.CellGap != 20 || disk.StartRotation != 90 {
		t.Errorf("saved config gap %v rotation %v, %v", disk.CellGap, disk.StartRotation, err)
	}
	before := e.r.State().Version
	e.r.Regenerate()
	if e.rt.lastEvent().Version <= before {
		t.Error("Regenerate sent no event")
	}
}
