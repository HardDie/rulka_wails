package bindings

import (
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"testing/fstest"

	"github.com/wailsapp/wails/v2/pkg/runtime"

	"rulka_wails/internal/overlay"
)

// overlayRuntime records overlay status events and the clipboard.
type overlayRuntime struct {
	mu       sync.Mutex
	statuses []overlay.Status
	clip     string
	clipErr  error
}

func (r *overlayRuntime) EventsEmit(name string, data ...any) {
	if name != OverlayStatusEvent || len(data) != 1 {
		panic(fmt.Sprintf("unexpected event %s %v", name, data))
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	r.statuses = append(r.statuses, data[0].(overlay.Status))
}

func (r *overlayRuntime) OpenDirectoryDialog(runtime.OpenDialogOptions) (string, error) {
	return "", nil
}

func (r *overlayRuntime) OpenFileDialog(runtime.OpenDialogOptions) (string, error) {
	return "", nil
}

func (r *overlayRuntime) ClipboardSetText(s string) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.clipErr != nil {
		return r.clipErr
	}
	r.clip = s
	return nil
}

func (r *overlayRuntime) last() overlay.Status {
	r.mu.Lock()
	defer r.mu.Unlock()
	if len(r.statuses) == 0 {
		return overlay.Status{}
	}
	return r.statuses[len(r.statuses)-1]
}

// freePort is a port no one listens on, in the overlay's range.
func freePort(t *testing.T) int {
	t.Helper()
	for range 20 {
		ln, err := net.Listen("tcp", "127.0.0.1:0")
		if err != nil {
			t.Fatal(err)
		}
		p := ln.Addr().(*net.TCPAddr).Port
		ln.Close()
		if overlay.ValidPort(p) {
			return p
		}
	}
	t.Fatal("no free port")
	return 0
}

// busyPort holds a listener until the test ends.
func busyPort(t *testing.T) int {
	t.Helper()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { ln.Close() })
	return ln.Addr().(*net.TCPAddr).Port
}

type overlayEnv struct {
	o    *Overlay
	srv  *overlay.Server
	rt   *overlayRuntime
	path string
}

// newOverlayEnv builds a real server on port with a fake page,
// wired as app.go wires it.
func newOverlayEnv(t *testing.T, s overlay.Settings) overlayEnv {
	t.Helper()
	rt := &overlayRuntime{}
	srv := overlay.New(overlay.Options{
		Host:     s.Host,
		Port:     s.Port,
		Page:     fstest.MapFS{overlay.PageFile: {Data: []byte("overlay page")}},
		OnStatus: OverlayStatus(rt),
	})
	t.Cleanup(func() { srv.Stop() })
	path := filepath.Join(t.TempDir(), overlay.AppDir, overlay.FileName)
	return overlayEnv{o: NewOverlay(srv, s, path, rt), srv: srv, rt: rt, path: path}
}

func (e overlayEnv) saved(t *testing.T) overlay.Settings {
	t.Helper()
	s, err := overlay.Load(e.path)
	if err != nil {
		t.Fatal(err)
	}
	return s
}

func getPage(u string) (int, string) {
	resp, err := http.Get(u)
	if err != nil {
		return 0, ""
	}
	defer resp.Body.Close()
	b, _ := io.ReadAll(resp.Body)
	return resp.StatusCode, string(b)
}

// Toggle on: the server runs, the URL serves the page, the status
// goes to the window and the file says enabled. Toggle off reverses it.
func TestOverlayToggle(t *testing.T) {
	port := freePort(t)
	e := newOverlayEnv(t, overlay.Settings{Port: port, Host: "127.0.0.1"})
	if e.o.Settings().Enabled || e.o.Status().State != overlay.Stopped {
		t.Fatalf("start: %+v %+v", e.o.Settings(), e.o.Status())
	}
	if err := e.o.SetEnabled(true); err != nil {
		t.Fatal(err)
	}
	want := fmt.Sprintf("http://127.0.0.1:%d/", port)
	if e.o.URL() != want || e.o.Status().State != overlay.Running {
		t.Fatalf("url %q status %+v", e.o.URL(), e.o.Status())
	}
	if st := e.rt.last(); st.State != overlay.Running || st.URL != want {
		t.Errorf("event %+v", st)
	}
	if code, body := getPage(e.o.URL()); code != 200 || body != "overlay page" {
		t.Errorf("GET %s: %d %q", e.o.URL(), code, body)
	}
	if s := e.saved(t); !s.Enabled || s.Port != port {
		t.Errorf("saved %+v", s)
	}

	if err := e.o.SetEnabled(false); err != nil {
		t.Fatal(err)
	}
	if st := e.rt.last(); st.State != overlay.Stopped {
		t.Errorf("event %+v", st)
	}
	if code, _ := getPage(want); code != 0 {
		t.Errorf("still serving: %d", code)
	}
	if s := e.saved(t); s.Enabled {
		t.Errorf("saved %+v", s)
	}
}

// A port change while running moves the page and is saved.
func TestOverlayPortChange(t *testing.T) {
	a, b := freePort(t), freePort(t)
	e := newOverlayEnv(t, overlay.Settings{Port: a, Host: "127.0.0.1"})
	if err := e.o.SetEnabled(true); err != nil {
		t.Fatal(err)
	}
	if err := e.o.SetPort(b); err != nil {
		t.Fatal(err)
	}
	if st := e.rt.last(); st.State != overlay.Running || st.Port != b {
		t.Errorf("event %+v", st)
	}
	if code, _ := getPage(e.o.URL()); code != 200 || !strings.Contains(e.o.URL(), fmt.Sprint(b)) {
		t.Errorf("new port %s: %d", e.o.URL(), code)
	}
	if code, _ := getPage(fmt.Sprintf("http://127.0.0.1:%d/", a)); code != 0 {
		t.Errorf("old port still open: %d", code)
	}
	if s := e.saved(t); s.Port != b || !s.Enabled {
		t.Errorf("saved %+v", s)
	}
}

// While stopped, the port is only stored; out-of-range ports change nothing.
func TestOverlayPortStoppedAndInvalid(t *testing.T) {
	b := freePort(t)
	e := newOverlayEnv(t, overlay.Default())
	if err := e.o.SetPort(b); err != nil {
		t.Fatal(err)
	}
	if st := e.o.Status(); st.State != overlay.Stopped || st.Port != b {
		t.Errorf("status %+v", st)
	}
	if s := e.saved(t); s.Port != b || s.Enabled {
		t.Errorf("saved %+v", s)
	}
	n := len(e.rt.statuses)
	for _, p := range []int{0, 80, overlay.PortMin - 1, overlay.PortMax + 1} {
		if err := e.o.SetPort(p); err == nil {
			t.Errorf("SetPort(%d) no error", p)
		}
	}
	if e.o.Settings().Port != b || e.o.Status().Port != b || len(e.rt.statuses) != n {
		t.Errorf("invalid port changed something: %+v", e.o.Status())
	}
}

// A busy port at toggle-on gives status error with the message; the
// setting stays on. A free port then starts it at once.
func TestOverlayBusyPort(t *testing.T) {
	busy := busyPort(t)
	e := newOverlayEnv(t, overlay.Settings{Port: busy, Host: "127.0.0.1"})
	if err := e.o.SetEnabled(true); err == nil {
		t.Fatal("no error on a busy port")
	}
	if st := e.rt.last(); st.State != overlay.Error || st.Error == "" {
		t.Errorf("event %+v", st)
	}
	if s := e.saved(t); !s.Enabled {
		t.Errorf("saved %+v", s)
	}
	free := freePort(t)
	if err := e.o.SetPort(free); err != nil {
		t.Fatal(err)
	}
	if st := e.rt.last(); st.State != overlay.Running || st.Port != free || st.Error != "" {
		t.Errorf("after a free port %+v", st)
	}
	// Running: a busy new port keeps the old one, says why, saves nothing new.
	if err := e.o.SetPort(busyPort(t)); err == nil {
		t.Fatal("no error on a busy new port")
	}
	if st := e.rt.last(); st.State != overlay.Running || st.Port != free || st.Error == "" {
		t.Errorf("busy new port %+v", st)
	}
	if s := e.saved(t); s.Port != free {
		t.Errorf("saved %+v", s)
	}
}

// The URL goes to the clipboard; an unspecified host shows 127.0.0.1.
func TestOverlayCopyURL(t *testing.T) {
	e := newOverlayEnv(t, overlay.Settings{Port: 4800, Host: "0.0.0.0"})
	u, err := e.o.CopyURL()
	if err != nil || u != "http://127.0.0.1:4800/" || e.rt.clip != u {
		t.Errorf("CopyURL = %q, %v; clipboard %q", u, err, e.rt.clip)
	}
	e.rt.clipErr = errors.New("no clipboard")
	if _, err := e.o.CopyURL(); err == nil {
		t.Error("clipboard error lost")
	}
}

// A save failure is returned; the server still follows the toggle.
func TestOverlaySaveError(t *testing.T) {
	port := freePort(t)
	e := newOverlayEnv(t, overlay.Settings{Port: port, Host: "127.0.0.1"})
	// A file where the folder should be.
	e.o.path = filepath.Join(e.path, "x", overlay.FileName)
	if err := overlay.Save(e.path, overlay.Default()); err != nil {
		t.Fatal(err)
	}
	err := e.o.SetEnabled(true)
	if err == nil || !strings.Contains(err.Error(), "save overlay settings") {
		t.Errorf("err = %v", err)
	}
	if e.o.Status().State != overlay.Running || !e.o.Settings().Enabled {
		t.Errorf("status %+v", e.o.Status())
	}
}

// Changes from many goroutines leave the file equal to Settings().
func TestOverlayConcurrent(t *testing.T) {
	e := newOverlayEnv(t, overlay.Default())
	var wg sync.WaitGroup
	for i := range 8 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			e.o.SetPort(overlay.PortMin + 100 + i)
			e.o.Settings()
			e.o.Status()
		}()
	}
	wg.Wait()
	if s := e.saved(t); s != e.o.Settings() {
		t.Errorf("file %+v, memory %+v", s, e.o.Settings())
	}
}
