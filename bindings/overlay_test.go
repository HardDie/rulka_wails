package bindings

import (
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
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
	// file is what OpenFileDialog returns; opts are its calls.
	file string
	opts []runtime.OpenDialogOptions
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

func (r *overlayRuntime) OpenFileDialog(o runtime.OpenDialogOptions) (string, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.opts = append(r.opts, o)
	return r.file, nil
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

// newServer builds a real server with a fake page, wired as app.go wires it.
func newServer(t *testing.T, s overlay.Settings, rt *overlayRuntime) *overlay.Server {
	t.Helper()
	srv := overlay.New(overlay.Options{
		Host:     s.Host,
		Port:     s.Port,
		Page:     fstest.MapFS{overlay.PageFile: {Data: []byte("overlay page")}},
		OnStatus: OverlayStatus(rt),
	})
	t.Cleanup(func() { srv.Stop() })
	return srv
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

// The URL goes to the clipboard; an unspecified host shows 127.0.0.1.
func TestOverlayCopyURL(t *testing.T) {
	rt := &overlayRuntime{}
	o := NewOverlay(newServer(t, overlay.Settings{Port: 4800, Host: "0.0.0.0"}, rt), rt)
	u, err := o.CopyURL()
	if err != nil || u != "http://127.0.0.1:4800/" || rt.clip != u || o.Status().Port != 4800 {
		t.Errorf("CopyURL = %q, %v; clipboard %q", u, err, rt.clip)
	}
	rt.clipErr = errors.New("no clipboard")
	if _, err := o.CopyURL(); err == nil {
		t.Error("clipboard error lost")
	}
}
