package main

import (
	"context"
	"fmt"
	"image"
	"image/png"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"testing/fstest"

	"github.com/wailsapp/wails/v2/pkg/runtime"

	"rulka_wails/bindings"
	"rulka_wails/internal/config"
	"rulka_wails/internal/content"
	"rulka_wails/internal/global"
	"rulka_wails/internal/media"
	"rulka_wails/internal/overlay"
	"rulka_wails/internal/roulette"
)

func TestWindowTitle(t *testing.T) {
	if WindowTitle != "Rulka" {
		t.Fatalf("WindowTitle = %q", WindowTitle)
	}
}

func TestDefaultPaths(t *testing.T) {
	p, err := DefaultPaths()
	if err != nil {
		t.Skip("no user config dir:", err)
	}
	if filepath.Base(p.Config) != config.FileName || filepath.Base(p.Content) != content.StateFile ||
		filepath.Base(p.Global) != global.FileName || filepath.Base(p.Overlay) != overlay.FileName {
		t.Errorf("paths %+v", p)
	}
}

// appRuntime is a fake Wails runtime: one folder picker, events counted,
// overlay statuses kept.
type appRuntime struct {
	mu       sync.Mutex
	dir      string
	events   int
	statuses []overlay.Status
}

func (r *appRuntime) EventsEmit(name string, data ...any) {
	r.mu.Lock()
	defer r.mu.Unlock()
	switch name {
	case bindings.StateEvent:
		r.events++
	case bindings.OverlayStatusEvent:
		r.statuses = append(r.statuses, data[0].(overlay.Status))
	}
}

func (r *appRuntime) OpenDirectoryDialog(runtime.OpenDialogOptions) (string, error) {
	return r.dir, nil
}

func (r *appRuntime) OpenFileDialog(runtime.OpenDialogOptions) (string, error) {
	return "", nil
}

func (r *appRuntime) ClipboardSetText(string) error { return nil }

func tempPaths(t *testing.T) Paths {
	home := t.TempDir()
	return Paths{
		Config:  filepath.Join(home, config.AppDir, config.FileName),
		Content: filepath.Join(home, content.AppDir, content.StateFile),
		Global:  filepath.Join(home, global.AppDir, global.FileName),
		Overlay: filepath.Join(home, overlay.AppDir, overlay.FileName),
	}
}

func TestAppLoadsSavedFiles(t *testing.T) {
	p := tempPaths(t)
	c := config.Default()
	c.CellGap = 25
	if err := config.Save(p.Config, c); err != nil {
		t.Fatal(err)
	}
	last := t.TempDir()
	if err := content.SaveState(p.Content, content.State{LastFolder: last}); err != nil {
		t.Fatal(err)
	}
	if err := global.Save(p.Global, global.Config{CurrentLanguage: global.EN}); err != nil {
		t.Fatal(err)
	}
	a := NewApp(p, nil)
	st := a.Roulette.State()
	if st.Config.CellGap != 25 || st.LastFolder != last {
		t.Errorf("gap %v, folder %q", st.Config.CellGap, st.LastFolder)
	}
	if a.Settings.Get().Language != "en" {
		t.Errorf("language %q", a.Settings.Get().Language)
	}
	a.shutdown(context.Background())
}

// setLocale fakes the OS language for one test.
func setLocale(t *testing.T, tag string) {
	t.Helper()
	old := systemLocale
	systemLocale = func() string { return tag }
	t.Cleanup(func() { systemLocale = old })
}

// First start: the language follows the OS and is written at once.
// A later start keeps it, even with another OS language.
func TestAppFirstStartLanguage(t *testing.T) {
	cases := map[string]string{"ru-RU": "ru", "ru": "ru", "en-US": "en", "uk-UA": "en", "": "en"}
	for tag, want := range cases {
		p := tempPaths(t)
		setLocale(t, tag)
		a := newApp(p, &appRuntime{}, nil)
		if got := a.Settings.Get().Language; got != want {
			t.Errorf("%q: language %q, want %q", tag, got, want)
		}
		a.shutdown(context.Background())
		if _, err := os.Stat(p.Global); err != nil {
			t.Errorf("%q: global.json not written: %v", tag, err)
		}
		other := "ru-RU"
		if want == "ru" {
			other = "en-US"
		}
		setLocale(t, other)
		b := newApp(p, &appRuntime{}, nil)
		if got := b.Settings.Get().Language; got != want {
			t.Errorf("%q then %q: language %q, want %q", tag, other, got, want)
		}
		b.shutdown(context.Background())
	}
}

func TestAppBrokenFiles(t *testing.T) {
	p := tempPaths(t)
	for _, f := range []string{p.Config, p.Content, p.Global, p.Overlay} {
		if err := os.MkdirAll(filepath.Dir(f), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(f, []byte("{"), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	setLocale(t, "ru_RU.UTF-8")
	a := newApp(p, &appRuntime{}, nil)
	st := a.Roulette.State()
	if st.Config.CellGap != config.Default().CellGap || st.LastFolder != "" || a.Settings.Get().Language != "ru" {
		t.Errorf("not defaults: gap %v, folder %q, language %q", st.Config.CellGap, st.LastFolder, a.Settings.Get().Language)
	}
	if a.overlaySettings != overlay.Default() || a.Overlay.Status().Port != overlay.DefaultPort {
		t.Errorf("overlay not defaults: %+v", a.overlaySettings)
	}
}

func listenPort(t *testing.T) (int, func()) {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	return ln.Addr().(*net.TCPAddr).Port, func() { ln.Close() }
}

// An enabled overlay starts with the app, serves the page and the
// window's images, and stops with the app.
func TestAppOverlay(t *testing.T) {
	p := tempPaths(t)
	port, release := listenPort(t)
	release()
	if err := overlay.Save(p.Overlay, overlay.Settings{Enabled: true, Port: port, Host: "127.0.0.1"}); err != nil {
		t.Fatal(err)
	}
	page := fstest.MapFS{overlay.PageFile: {Data: []byte("overlay page")}}
	a := newApp(p, &appRuntime{}, page)
	a.startup(context.Background())
	if st := a.Overlay.Status(); st.State != overlay.Running {
		t.Fatalf("status %+v", st)
	}
	resp, err := http.Get(fmt.Sprintf("http://127.0.0.1:%d/", port))
	if err != nil {
		t.Fatal(err)
	}
	body, _ := io.ReadAll(resp.Body)
	resp.Body.Close()
	if resp.StatusCode != 200 || string(body) != "overlay page" {
		t.Errorf("GET /: %d %q", resp.StatusCode, body)
	}
	resp, err = http.Get(fmt.Sprintf("http://127.0.0.1:%d%s", port, media.URL(1)))
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusNotFound {
		t.Errorf("unloaded image: %d", resp.StatusCode)
	}
	// The state stream is wired to the service.
	resp, err = http.Get(fmt.Sprintf("http://127.0.0.1:%d%s", port, overlay.EventsPath))
	if err != nil {
		t.Fatal(err)
	}
	head := make([]byte, 64)
	n, _ := io.ReadAtLeast(resp.Body, head, len("retry: 1000\n\nevent: state\n"))
	resp.Body.Close()
	if !strings.HasPrefix(string(head[:n]), "retry: 1000\n\nevent: state\ndata: {") {
		t.Errorf("GET /events: %q", head[:n])
	}
	a.shutdown(context.Background())
	if st := a.Overlay.Status(); st.State != overlay.Stopped {
		t.Errorf("after shutdown %+v", st)
	}
}

// Settings.Save drives the app's server: its statuses reach the window
// and overlay.json follows.
func TestAppOverlayBinding(t *testing.T) {
	p := tempPaths(t)
	port, release := listenPort(t)
	release()
	rt := &appRuntime{}
	a := newApp(p, rt, fstest.MapFS{overlay.PageFile: {Data: []byte("overlay page")}})
	a.startup(context.Background())
	defer a.shutdown(context.Background())
	f := a.Settings.Get()
	f.Overlay = bindings.OverlayForm{Enabled: true, Port: port}
	if _, err := a.Settings.Save(f); err != nil {
		t.Fatal(err)
	}
	if a.Overlay.Status().State != overlay.Running {
		t.Fatalf("status %+v", a.Overlay.Status())
	}
	rt.mu.Lock()
	last := rt.statuses[len(rt.statuses)-1]
	rt.mu.Unlock()
	if last.State != overlay.Running || last.Port != port {
		t.Errorf("last event %+v", last)
	}
	resp, err := http.Get(a.OverlayUI.URL())
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if resp.StatusCode != 200 {
		t.Errorf("GET %s: %d", a.OverlayUI.URL(), resp.StatusCode)
	}
	if s, err := overlay.Load(p.Overlay); err != nil || !s.Enabled || s.Port != port {
		t.Errorf("saved %+v, %v", s, err)
	}
	// The next run starts it from the file.
	a.shutdown(context.Background())
	b := newApp(p, &appRuntime{}, nil)
	b.startup(context.Background())
	defer b.shutdown(context.Background())
	if st := b.Overlay.Status(); st.State != overlay.Running || st.Port != port {
		t.Errorf("next run %+v", st)
	}
}

// A busy port is logged; the app still starts.
func TestAppOverlayBusyPort(t *testing.T) {
	p := tempPaths(t)
	port, release := listenPort(t)
	defer release()
	if err := overlay.Save(p.Overlay, overlay.Settings{Enabled: true, Port: port, Host: "127.0.0.1"}); err != nil {
		t.Fatal(err)
	}
	a := newApp(p, &appRuntime{}, nil)
	a.startup(context.Background())
	if st := a.Overlay.Status(); st.State != overlay.Error || st.Error == "" {
		t.Errorf("status %+v", st)
	}
	a.shutdown(context.Background())
}

// The app pushes events after attach, serves loaded images by ID
// and remembers the folder for the next run.
func TestAppFlow(t *testing.T) {
	dir := t.TempDir()
	f, err := os.Create(filepath.Join(dir, "cat.png"))
	if err != nil {
		t.Fatal(err)
	}
	if err := png.Encode(f, image.NewRGBA(image.Rect(0, 0, 3, 3))); err != nil {
		t.Fatal(err)
	}
	f.Close()

	p := tempPaths(t)
	rt := &appRuntime{dir: dir}
	a := newApp(p, rt, nil)
	a.startup(context.Background()) // no Wails runtime: a.wails is nil
	if _, err := a.Roulette.OpenFolder(); err != nil {
		t.Fatal(err)
	}
	if rt.events == 0 {
		t.Error("no state events after startup")
	}
	st := a.Roulette.State()
	if len(st.Items) != 1 {
		t.Fatalf("items %+v", st.Items)
	}

	rec := httptest.NewRecorder()
	a.Images.ServeHTTP(rec, httptest.NewRequest("GET", media.URL(st.Items[0].ID), nil))
	if rec.Code != http.StatusOK || rec.Header().Get("Content-Type") != "image/png" {
		t.Errorf("image: %d %q", rec.Code, rec.Header().Get("Content-Type"))
	}
	rec = httptest.NewRecorder()
	a.Images.ServeHTTP(rec, httptest.NewRequest("GET", media.URL(st.Items[0].ID+1), nil))
	if rec.Code != http.StatusNotFound {
		t.Errorf("unknown image: %d", rec.Code)
	}

	a.shutdown(context.Background())
	n := rt.events
	a.Roulette.Clear()
	if rt.events != n {
		t.Error("events after shutdown")
	}
	if again := NewApp(p, nil); again.Roulette.State().LastFolder != dir {
		t.Errorf("last folder not kept: %q", again.Roulette.State().LastFolder)
	}
}

// The window's Media handler serves images and sound files; the OBS
// server serves the same sound file (ADR 022).
func TestAppServesSoundFiles(t *testing.T) {
	dir := t.TempDir()
	mp3 := filepath.Join(dir, "tick.mp3")
	if err := os.WriteFile(mp3, []byte("mp3 bytes"), 0o644); err != nil {
		t.Fatal(err)
	}
	a := newApp(tempPaths(t), &appRuntime{dir: dir}, nil)
	defer a.svc.Close()
	get := func(h http.Handler, path string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		r := httptest.NewRequest("GET", path, nil)
		r.Host = "127.0.0.1:4747"
		h.ServeHTTP(rec, r)
		return rec
	}
	url := media.SoundURL(config.SoundArrow, "k")
	if rec := get(a.Media, url); rec.Code != http.StatusNotFound {
		t.Errorf("default sound served: %d", rec.Code)
	}
	f := a.Settings.Get()
	for i := range f.Config.CustomSounds {
		if f.Config.CustomSounds[i].ElementID == config.SoundArrow {
			f.Config.CustomSounds[i].FilePath = mp3
		}
	}
	if _, err := a.Settings.Save(f); err != nil {
		t.Fatal(err)
	}
	for name, h := range map[string]http.Handler{"window": a.Media, "obs": a.Overlay.Handler()} {
		rec := get(h, url)
		if rec.Code != http.StatusOK || rec.Body.String() != "mp3 bytes" || rec.Header().Get("Content-Type") != "audio/mpeg" {
			t.Errorf("%s: %d %q %q", name, rec.Code, rec.Header().Get("Content-Type"), rec.Body.String())
		}
	}
	if rec := get(a.Media, "/img/1"); rec.Code != http.StatusNotFound {
		t.Errorf("unknown image: %d", rec.Code)
	}
	if rec := get(a.Media, "/other"); rec.Code != http.StatusNotFound {
		t.Errorf("other path: %d", rec.Code)
	}
}

// frontend/src/lib/backend.ts, model.ts and update.ts repeat the Go names.
func TestFrontendNames(t *testing.T) {
	for _, c := range []struct{ file, want string }{
		{"backend.ts", "STATE_EVENT = '" + bindings.StateEvent + "'"},
		{"backend.ts", "OVERLAY_STATUS_EVENT = '" + bindings.OverlayStatusEvent + "'"},
		{"backend.ts", "UPDATE_STATUS_EVENT = '" + bindings.UpdateStatusEvent + "'"},
		{"update.ts", "UPDATE_STATES = ['" + strings.Join([]string{
			bindings.UpdateIdle, bindings.UpdateChecking, bindings.UpdateUpToDate, bindings.UpdateAvailable,
			bindings.UpdateDownloading, bindings.UpdateReady, bindings.UpdateError, bindings.UpdateDev,
		}, "', '") + "']"},
		{"model.ts", "IMAGE_PREFIX = '" + media.Prefix + "'"},
		{"model.ts", "SOUND_PREFIX = '" + media.SoundPrefix + "'"},
		{"form.ts", "SOUND_EXTENSIONS = ['" + strings.Join(config.SoundExtensions, "', '") + "']"},
	} {
		src, err := os.ReadFile(filepath.Join("frontend", "src", "lib", c.file))
		if err != nil {
			t.Fatal(err)
		}
		if !strings.Contains(string(src), c.want) {
			t.Errorf("%s lacks %q", c.file, c.want)
		}
	}
}

// frontend/src/lib/form.ts repeats the input limits of internal/config,
// the overlay port range and the work window size (roulette.FieldSize).
// Volumes and the arrow size are in percent there.
func TestFrontendLimits(t *testing.T) {
	src, err := os.ReadFile(filepath.Join("frontend", "src", "lib", "form.ts"))
	if err != nil {
		t.Fatal(err)
	}
	for name, lim := range map[string][2]float64{
		"cellWidth":     {config.CellWidthMin, config.CellWidthMax},
		"cellHeight":    {config.CellHeightMin, config.CellHeightMax},
		"cellGap":       {config.CellGapMin, config.CellGapMax},
		"moveSpeed":     {config.MoveSpeedMin, config.MoveSpeedMax},
		"acceleration":  {config.AccelerationMin, config.AccelerationMax},
		"evenMoveTimer": {config.EvenMoveTimerMin, config.EvenMoveTimerMax},
		"decceleration": {config.DecelerationMin, config.DecelerationMax},
		"cellCount":     {config.CellCountMin, config.CellCountMax},
		"fieldSide":     {0, config.FieldSideMax},
		"fieldTop":      {0, config.FieldTopMax},
		"paddingSide":   {0, config.PaddingSideMax},
		"paddingTop":    {0, config.PaddingTopMax},
		"volume":        {0, 100},
		"arrowSize":     {config.ArrowCoverageMin * 100, config.ArrowCoverageMax * 100},
		"port":          {overlay.PortMin, overlay.PortMax},
	} {
		want := fmt.Sprintf("%s: [%g, %g],", name, lim[0], lim[1])
		if !strings.Contains(string(src), want) {
			t.Errorf("form.ts lacks %q", want)
		}
	}
	for _, want := range []string{
		fmt.Sprintf("CELL_WIDTH_FLOOR = %d", config.CellWidthFloor),
		fmt.Sprintf("CELL_HEIGHT_FLOOR = %d", config.CellHeightFloor),
	} {
		if !strings.Contains(string(src), want) {
			t.Errorf("form.ts lacks %q", want)
		}
	}
	ov, err := os.ReadFile(filepath.Join("frontend", "src", "lib", "overlay.ts"))
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{
		fmt.Sprintf("WORK_WIDTH = %d", roulette.WorkWidth),
		fmt.Sprintf("WORK_HEIGHT = %d", roulette.WorkHeight),
	} {
		if !strings.Contains(string(ov), want) {
			t.Errorf("overlay.ts lacks %q", want)
		}
	}
}

// frontend/src/lib/obs.ts repeats the default status of internal/overlay.
// The port range is in form.ts (TestFrontendLimits).
func TestFrontendOverlayLimits(t *testing.T) {
	src, err := os.ReadFile(filepath.Join("frontend", "src", "lib", "obs.ts"))
	if err != nil {
		t.Fatal(err)
	}
	d := overlay.Default()
	for _, want := range []string{
		fmt.Sprintf("port: %d,", d.Port),
		fmt.Sprintf("host: '%s',", d.Host),
		fmt.Sprintf("url: '%s',", overlay.PageURL(d.Host, d.Port)),
	} {
		if !strings.Contains(string(src), want) {
			t.Errorf("obs.ts lacks %q", want)
		}
	}
}

// Files written before P6.5 still load into the form, and one Save
// writes all three back with the same values.
func TestAppSettingsOldFiles(t *testing.T) {
	p := tempPaths(t)
	rulka, err := os.ReadFile(filepath.Join("internal", "config", "testdata", "rulka-module-default.json"))
	if err != nil {
		t.Fatal(err)
	}
	for path, data := range map[string][]byte{
		p.Config:  rulka,
		p.Global:  []byte(`{"currentLanguage": 0}`),
		p.Overlay: []byte(`{"enabled": false, "port": 5000, "host": "127.0.0.1"}`),
	} {
		if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(path, data, 0o644); err != nil {
			t.Fatal(err)
		}
	}
	a := newApp(p, &appRuntime{}, nil)
	defer a.shutdown(context.Background())
	f := a.Settings.Get()
	want, err := config.Load(p.Config)
	if err != nil {
		t.Fatal(err)
	}
	if f.Language != "en" || f.Overlay != (bindings.OverlayForm{Port: 5000}) || f.Config.MoveSpeed != want.MoveSpeed {
		t.Errorf("form %q %+v speed %v", f.Language, f.Overlay, f.Config.MoveSpeed)
	}
	got, err := a.Settings.Save(f)
	if err != nil {
		t.Fatal(err)
	}
	b := newApp(p, &appRuntime{}, nil)
	defer b.shutdown(context.Background())
	if again := b.Settings.Get(); fmt.Sprint(again) != fmt.Sprint(got) {
		t.Errorf("reload %+v\nsaved %+v", again, got)
	}
}
