package bindings

import (
	"fmt"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"sync"
	"testing"

	"rulka_wails/internal/config"
	"rulka_wails/internal/global"
	"rulka_wails/internal/overlay"
	"rulka_wails/internal/roulette"
)

type settingsEnv struct {
	s      *Settings
	svc    *roulette.Service
	srv    *overlay.Server
	rt     *overlayRuntime
	paths  SettingsPaths
	global string
}

// newSettingsEnv wires a real service, language store and server to
// temp files, as app.go does.
func newSettingsEnv(t *testing.T, ov overlay.Settings) settingsEnv {
	t.Helper()
	home := t.TempDir()
	e := settingsEnv{
		rt: &overlayRuntime{},
		paths: SettingsPaths{
			Config:  filepath.Join(home, config.AppDir, config.FileName),
			Overlay: filepath.Join(home, overlay.AppDir, overlay.FileName),
		},
		global: filepath.Join(home, global.AppDir, global.FileName),
	}
	e.svc = roulette.New(roulette.Options{Config: config.Default()})
	t.Cleanup(e.svc.Close)
	// First start in Russian: Open writes global.json at once.
	store, err := global.Open(e.global, global.RU)
	if err != nil {
		t.Fatal(err)
	}
	e.srv = newServer(t, ov, e.rt)
	e.s = NewSettings(e.svc, store, e.srv, ov, e.paths, e.rt)
	return e
}

// files reads back the three files Save writes.
func (e settingsEnv) files(t *testing.T) (config.Config, global.Config, overlay.Settings) {
	t.Helper()
	c, err := config.Load(e.paths.Config)
	if err != nil {
		t.Fatal(err)
	}
	g, err := global.Load(e.global, global.RU)
	if err != nil {
		t.Fatal(err)
	}
	o, err := overlay.Load(e.paths.Overlay)
	if err != nil {
		t.Fatal(err)
	}
	return c, g, o
}

func (e settingsEnv) noFiles(t *testing.T) {
	t.Helper()
	for _, p := range []string{e.paths.Config, e.paths.Overlay} {
		if _, err := os.Stat(p); err == nil {
			t.Errorf("%s written", filepath.Base(p))
		}
	}
	// global.json holds the first-start language only.
	if g, err := global.Load(e.global, global.EN); err != nil || g.CurrentLanguage != global.RU {
		t.Errorf("global.json changed: %+v, %v", g, err)
	}
}

func TestSettingsGet(t *testing.T) {
	e := newSettingsEnv(t, overlay.Default())
	f := e.s.Get()
	if f.Language != "ru" || f.Overlay != (OverlayForm{Enabled: false, Port: overlay.DefaultPort}) {
		t.Errorf("form %+v %+v", f.Language, f.Overlay)
	}
	if !reflect.DeepEqual(f.Config, e.svc.State().Config) {
		t.Error("config differs from the service")
	}
	e.noFiles(t)
}

// One call applies the config, the language and the overlay, and
// writes all three files.
func TestSettingsSave(t *testing.T) {
	port := freePort(t)
	e := newSettingsEnv(t, overlay.Settings{Port: overlay.DefaultPort, Host: "127.0.0.1"})
	f := e.s.Get()
	f.Config.CellGap = 20
	f.Config.MoveSpeed = 1234
	f.Config.StartRotation = 90
	f.Language = "en"
	f.Overlay = OverlayForm{Enabled: true, Port: port}
	got, err := e.s.Save(f)
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(got, e.s.Get()) {
		t.Errorf("Save returned %+v, Get %+v", got, e.s.Get())
	}
	st := e.svc.State()
	if st.Config.CellGap != 20 || st.Config.MoveSpeed != 1234 || st.Config.StartRotation != 90 {
		t.Errorf("not applied: %+v", st.Config)
	}
	// Rotation recounts, as lib/form.ts does: round(1366 / 216) = 6 cells of round((1366 − 5·20) / 6).
	if got.Config.CellHeight != 211 || st.Layout.Count != 6 {
		t.Errorf("recount: height %v count %d", got.Config.CellHeight, st.Layout.Count)
	}
	if e.srv.Status().State != overlay.Running || e.srv.Status().Port != port {
		t.Errorf("server %+v", e.srv.Status())
	}
	if code, body := getPage(e.srv.Status().URL); code != 200 || body != "overlay page" {
		t.Errorf("GET: %d %q", code, body)
	}
	c, g, o := e.files(t)
	if !reflect.DeepEqual(c, got.Config) || g.CurrentLanguage != global.EN ||
		o != (overlay.Settings{Enabled: true, Port: port, Host: "127.0.0.1"}) {
		t.Errorf("files: gap %v, %+v, %+v", c.CellGap, g, o)
	}

	// Off again: the server stops, the page is gone, the file follows.
	f = got
	f.Overlay.Enabled = false
	if _, err := e.s.Save(f); err != nil {
		t.Fatal(err)
	}
	if e.srv.Status().State != overlay.Stopped {
		t.Errorf("server %+v", e.srv.Status())
	}
	if code, _ := getPage(fmt.Sprintf("http://127.0.0.1:%d/", port)); code != 0 {
		t.Errorf("still serving: %d", code)
	}
	if _, _, o := e.files(t); o.Enabled || o.Port != port {
		t.Errorf("overlay.json %+v", o)
	}
}

// A port change while running moves the page.
func TestSettingsPortChange(t *testing.T) {
	a, b := freePort(t), freePort(t)
	e := newSettingsEnv(t, overlay.Settings{Port: a, Host: "127.0.0.1"})
	f := e.s.Get()
	f.Overlay.Enabled = true
	if _, err := e.s.Save(f); err != nil {
		t.Fatal(err)
	}
	f.Overlay.Port = b
	got, err := e.s.Save(f)
	if err != nil || got.Overlay.Port != b {
		t.Fatalf("Save = %+v, %v", got.Overlay, err)
	}
	if st := e.rt.last(); st.State != overlay.Running || st.Port != b {
		t.Errorf("event %+v", st)
	}
	if code, _ := getPage(fmt.Sprintf("http://127.0.0.1:%d/", a)); code != 0 {
		t.Errorf("old port still open: %d", code)
	}
}

// Unknown language or a bad port: an error, and nothing changes.
func TestSettingsSaveRejects(t *testing.T) {
	e := newSettingsEnv(t, overlay.Default())
	before := e.s.Get()
	events := len(e.rt.statuses)
	version := e.svc.State().Version
	bad := []func(*Form){
		func(f *Form) { f.Language = "de" },
		func(f *Form) { f.Language = "" },
		func(f *Form) { f.Overlay.Port = 0 },
		func(f *Form) { f.Overlay.Port = 80 },
		func(f *Form) { f.Overlay.Port = overlay.PortMin - 1 },
		func(f *Form) { f.Overlay.Port = overlay.PortMax + 1 },
	}
	for i, edit := range bad {
		f := e.s.Get()
		f.Config.CellGap = 42
		f.Overlay.Enabled = true
		edit(&f)
		got, err := e.s.Save(f)
		if err == nil {
			t.Errorf("%d: no error", i)
		}
		if !reflect.DeepEqual(got, before) {
			t.Errorf("%d: returned %+v", i, got.Overlay)
		}
	}
	if !reflect.DeepEqual(e.s.Get(), before) || e.svc.State().Version != version ||
		len(e.rt.statuses) != events || e.srv.Status().State != overlay.Stopped {
		t.Error("a rejected Save changed something")
	}
	e.noFiles(t)
}

// Out-of-range numbers are clamped, in memory and on disk.
func TestSettingsSaveClamps(t *testing.T) {
	e := newSettingsEnv(t, overlay.Default())
	f := e.s.Get()
	f.Config.MoveSpeed = 1e6
	f.Config.CellGap = -3
	f.Config.FieldSize.Left = 5000
	f.Config.ImageParameters.Padding.Top = 9999
	f.Config.CustomSounds[0].Volume = 1.5
	got, err := e.s.Save(f)
	if err != nil {
		t.Fatal(err)
	}
	c := got.Config
	if c.MoveSpeed != config.MoveSpeedMax || c.CellGap != config.CellGapMin ||
		c.FieldSize.Left != config.FieldSideMax || c.ImageParameters.Padding.Top != config.PaddingTopMax ||
		c.CustomSounds[0].Volume != 1 {
		t.Errorf("not clamped: %+v", c)
	}
	if disk, _, _ := e.files(t); !reflect.DeepEqual(disk, c) {
		t.Error("file differs from the applied config")
	}
}

// A busy port is not a Save error: it shows in the status. The saved
// port is the one the server has.
func TestSettingsBusyPort(t *testing.T) {
	busy := busyPort(t)
	e := newSettingsEnv(t, overlay.Settings{Port: busy, Host: "127.0.0.1"})
	f := e.s.Get()
	f.Overlay.Enabled = true
	got, err := e.s.Save(f)
	if err != nil {
		t.Fatalf("busy port: %v", err)
	}
	if st := e.rt.last(); st.State != overlay.Error || st.Error == "" {
		t.Errorf("event %+v", st)
	}
	if _, _, o := e.files(t); !o.Enabled || o.Port != busy || got.Overlay != (OverlayForm{true, busy}) {
		t.Errorf("saved %+v, returned %+v", o, got.Overlay)
	}
	// A free port starts it.
	free := freePort(t)
	f.Overlay.Port = free
	if _, err := e.s.Save(f); err != nil {
		t.Fatal(err)
	}
	if st := e.srv.Status(); st.State != overlay.Running || st.Port != free {
		t.Errorf("free port %+v", st)
	}
	// Running: a busy new port keeps the old one and says why.
	f.Overlay.Port = busyPort(t)
	got, err = e.s.Save(f)
	if err != nil {
		t.Fatalf("busy new port: %v", err)
	}
	if st := e.srv.Status(); st.State != overlay.Running || st.Port != free || st.Error == "" {
		t.Errorf("busy new port %+v", st)
	}
	if _, _, o := e.files(t); o.Port != free || got.Overlay.Port != free {
		t.Errorf("saved %+v, returned %+v", o, got.Overlay)
	}
}

// A write error is returned; the form is still applied, and the other
// files are still written.
func TestSettingsWriteError(t *testing.T) {
	e := newSettingsEnv(t, overlay.Default())
	// A file where the config folder should be.
	blocker := filepath.Join(t.TempDir(), "file")
	if err := os.WriteFile(blocker, nil, 0o644); err != nil {
		t.Fatal(err)
	}
	e.s.paths.Config = filepath.Join(blocker, config.FileName)
	f := e.s.Get()
	f.Config.CellGap = 30
	f.Language = "en"
	got, err := e.s.Save(f)
	if err == nil || !strings.Contains(err.Error(), "save config") {
		t.Errorf("err = %v", err)
	}
	if got.Config.CellGap != 30 || e.svc.State().Config.CellGap != 30 || got.Language != "en" {
		t.Error("form not applied")
	}
	if _, err := os.Stat(e.paths.Overlay); err != nil {
		t.Errorf("overlay.json not written: %v", err)
	}
	if g, _ := global.Load(e.global, global.RU); g.CurrentLanguage != global.EN {
		t.Error("global.json not written")
	}
}

// Every write error is reported, the language one too.
func TestSettingsWriteErrors(t *testing.T) {
	e := newSettingsEnv(t, overlay.Default())
	blocker := filepath.Join(t.TempDir(), "file")
	if err := os.WriteFile(blocker, nil, 0o644); err != nil {
		t.Fatal(err)
	}
	store, _ := global.Open(filepath.Join(blocker, global.FileName), global.RU)
	e.s.lang = store
	e.s.paths = SettingsPaths{Config: filepath.Join(blocker, "c.json"), Overlay: filepath.Join(blocker, "o.json")}
	_, err := e.s.Save(e.s.Get())
	for _, want := range []string{"save config", "save language", "save overlay settings"} {
		if err == nil || !strings.Contains(err.Error(), want) {
			t.Errorf("err %v lacks %q", err, want)
		}
	}
}

// Saves from many goroutines: each one is applied whole, and the files
// match the last one (run with -race).
func TestSettingsConcurrent(t *testing.T) {
	e := newSettingsEnv(t, overlay.Default())
	var wg sync.WaitGroup
	for i := range 8 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			f := e.s.Get()
			f.Config.CellGap = float64(i)
			f.Config.MoveSpeed = float64(1000 + i)
			f.Language = []string{"ru", "en"}[i%2]
			f.Overlay.Port = overlay.PortMin + 100 + i
			got, err := e.s.Save(f)
			if err != nil {
				t.Error(err)
				return
			}
			// One form is applied whole: its gap and speed come together.
			if got.Config.MoveSpeed-got.Config.CellGap != 1000 {
				t.Errorf("mixed forms: gap %v speed %v", got.Config.CellGap, got.Config.MoveSpeed)
			}
		}()
	}
	wg.Wait()
	want := e.s.Get()
	c, g, o := e.files(t)
	if !reflect.DeepEqual(c, want.Config) || g.CurrentLanguage.Code() != want.Language ||
		o.Port != want.Overlay.Port || o.Enabled != want.Overlay.Enabled {
		t.Errorf("files differ from memory: %+v %+v", g, o)
	}
}

// PickSound only asks for a path; Save stores it (ADR 022).
func TestSettingsPickSound(t *testing.T) {
	e := newSettingsEnv(t, overlay.Default())
	if p, err := e.s.PickSound(); p != "" || err != nil {
		t.Fatalf("cancel = %q, %v", p, err)
	}
	e.rt.file = "/music/tick.ogg"
	if p, err := e.s.PickSound(); p != "/music/tick.ogg" || err != nil {
		t.Fatalf("pick = %q, %v", p, err)
	}
	o := e.rt.opts[1]
	if o.Title != SoundTitle || len(o.Filters) != 1 || o.Filters[0].Pattern != "*.mp3;*.wav;*.ogg" {
		t.Errorf("dialog = %+v", o)
	}
	if _, ok := e.svc.State().Config.SoundFile(config.SoundArrow); ok {
		t.Error("a pick changed the config")
	}
	e.noFiles(t)
}

// A saved file is served through SoundLookup; a reset stops it.
func TestSettingsSaveSoundFile(t *testing.T) {
	e := newSettingsEnv(t, overlay.Default())
	lookup := SoundLookup(e.svc)
	f := e.s.Get()
	for i := range f.Config.CustomSounds {
		if f.Config.CustomSounds[i].ElementID == config.SoundArrow {
			f.Config.CustomSounds[i].FilePath = "/s/tick.wav"
		}
	}
	got, err := e.s.Save(f)
	if err != nil {
		t.Fatal(err)
	}
	if p, ok := lookup(config.SoundArrow); !ok || p != "/s/tick.wav" {
		t.Errorf("lookup = %q %v", p, ok)
	}
	if s, _ := got.Config.Sound(config.SoundArrow); s.FilePath != "/s/tick.wav" {
		t.Errorf("saved form = %+v", s)
	}
	if c, _, _ := e.files(t); c.CustomSounds[0].FilePath != "/s/tick.wav" {
		t.Errorf("config.json sound = %+v", c.CustomSounds[0])
	}
	for i := range f.Config.CustomSounds {
		f.Config.CustomSounds[i].FilePath = ""
	}
	if _, err := e.s.Save(f); err != nil {
		t.Fatal(err)
	}
	if _, ok := lookup(config.SoundArrow); ok {
		t.Error("a reset sound is still served")
	}
}

// Preview applies a config to the service without a file; Get keeps the
// saved form (ADR 024).
func TestSettingsPreview(t *testing.T) {
	e := newSettingsEnv(t, overlay.Default())
	saved := e.s.Get()
	c := saved.Config.Clone()
	c.MoveSpeed = 4321
	c.CellGap = 99999 // clamped like Save
	e.s.Preview(c)
	st := e.svc.State()
	if st.Config.MoveSpeed != 4321 {
		t.Errorf("not applied: speed %v", st.Config.MoveSpeed)
	}
	if st.Config.CellGap != c.Clamp().CellGap {
		t.Errorf("not clamped: gap %v", st.Config.CellGap)
	}
	if !reflect.DeepEqual(e.s.Get(), saved) {
		t.Error("Get gives the preview")
	}
	e.noFiles(t)
}

// Discard applies the saved config again and returns the saved form.
func TestSettingsDiscard(t *testing.T) {
	e := newSettingsEnv(t, overlay.Default())
	saved := e.s.Get()
	c := saved.Config.Clone()
	c.StartRotation = 90
	c.MoveSpeed = 4321
	e.s.Preview(c)
	got := e.s.Discard()
	if !reflect.DeepEqual(got, saved) {
		t.Errorf("Discard returned %+v", got)
	}
	if !reflect.DeepEqual(e.svc.State().Config, saved.Config) {
		t.Errorf("service keeps the preview: %+v", e.svc.State().Config)
	}
	e.noFiles(t)
}

// After Save the saved config is the new one: Discard keeps it.
func TestSettingsDiscardAfterSave(t *testing.T) {
	e := newSettingsEnv(t, overlay.Default())
	f := e.s.Get()
	f.Config.MoveSpeed = 1234
	if _, err := e.s.Save(f); err != nil {
		t.Fatal(err)
	}
	c := f.Config.Clone()
	c.MoveSpeed = 4321
	e.s.Preview(c)
	if got := e.s.Discard(); got.Config.MoveSpeed != 1234 || e.svc.State().Config.MoveSpeed != 1234 {
		t.Errorf("discard: form %v, service %v", got.Config.MoveSpeed, e.svc.State().Config.MoveSpeed)
	}
}

// The form Get returns is a copy: editing it changes nothing held.
func TestSettingsGetCopy(t *testing.T) {
	e := newSettingsEnv(t, overlay.Default())
	f := e.s.Get()
	f.Config.ArrowsPresence[0] = !f.Config.ArrowsPresence[0]
	if reflect.DeepEqual(e.s.Get(), f) {
		t.Error("Get shares the saved config")
	}
}
