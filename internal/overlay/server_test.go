package overlay

import (
	"fmt"
	"io"
	"net"
	"net/http"
	"strings"
	"sync"
	"testing"
)

// freePort returns a port no one listens on, PortMin or above.
func freePort(t *testing.T) int {
	t.Helper()
	for range 20 {
		ln, err := net.Listen("tcp", "127.0.0.1:0")
		if err != nil {
			t.Fatal(err)
		}
		p := ln.Addr().(*net.TCPAddr).Port
		ln.Close()
		if ValidPort(p) {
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

type statusLog struct {
	mu   sync.Mutex
	list []Status
}

func (l *statusLog) add(s Status) {
	l.mu.Lock()
	defer l.mu.Unlock()
	l.list = append(l.list, s)
}

func (l *statusLog) states() []State {
	l.mu.Lock()
	defer l.mu.Unlock()
	var out []State
	for _, s := range l.list {
		out = append(out, s.State)
	}
	return out
}

func newTestServer(t *testing.T, port int, log *statusLog) *Server {
	s := New(Options{Host: "127.0.0.1", Port: port, Images: fakeImages, Page: testPage(), OnStatus: log.add})
	t.Cleanup(func() { s.Stop() })
	return s
}

func get(t *testing.T, url string) (int, string) {
	t.Helper()
	resp, err := http.Get(url)
	if err != nil {
		return 0, err.Error()
	}
	defer resp.Body.Close()
	b, _ := io.ReadAll(resp.Body)
	return resp.StatusCode, string(b)
}

func url(port int, path string) string { return fmt.Sprintf("http://127.0.0.1:%d%s", port, path) }

func TestServerStartStop(t *testing.T) {
	log := &statusLog{}
	port := freePort(t)
	s := newTestServer(t, port, log)
	if st := s.Status(); st.State != Stopped || st.Port != port || st.URL != url(port, "/") {
		t.Fatalf("initial %+v", st)
	}
	if s.Handler() == nil {
		t.Fatal("no handler")
	}
	if err := s.Start(); err != nil {
		t.Fatal(err)
	}
	if err := s.Start(); err != nil { // no-op
		t.Fatal(err)
	}
	if st := s.Status(); st.State != Running || st.Error != "" {
		t.Fatalf("after start %+v", st)
	}
	if code, body := get(t, url(port, "/")); code != 200 || !strings.Contains(body, "overlay") {
		t.Errorf("GET /: %d %q", code, body)
	}
	if code, body := get(t, url(port, "/img/3")); code != 200 || body != "img /img/3" {
		t.Errorf("GET /img/3: %d %q", code, body)
	}
	if code, _ := get(t, fmt.Sprintf("http://localhost:%d/assets/app.js", port)); code != 200 {
		t.Errorf("localhost asset: %d", code)
	}
	resp, err := http.Post(url(port, "/"), "text/plain", nil)
	if err != nil || resp.StatusCode != http.StatusMethodNotAllowed {
		t.Errorf("POST: %v %v", resp, err)
	}
	if resp != nil {
		resp.Body.Close()
	}
	req, _ := http.NewRequest("GET", url(port, "/"), nil)
	req.Host = "attacker.example"
	resp, err = http.DefaultClient.Do(req)
	if err != nil || resp.StatusCode != http.StatusForbidden {
		t.Errorf("bad Host: %v %v", resp, err)
	}
	if resp != nil {
		resp.Body.Close()
	}

	if err := s.Stop(); err != nil {
		t.Fatal(err)
	}
	if err := s.Stop(); err != nil { // no-op
		t.Fatal(err)
	}
	if st := s.Status(); st.State != Stopped {
		t.Fatalf("after stop %+v", st)
	}
	if code, _ := get(t, url(port, "/")); code != 0 {
		t.Errorf("still serving after stop: %d", code)
	}
	if got := fmt.Sprint(log.states()); got != "[running stopped]" {
		t.Errorf("status events %s", got)
	}
	// Restart on the same port.
	if err := s.Start(); err != nil {
		t.Fatal(err)
	}
	if code, _ := get(t, url(port, "/")); code != 200 {
		t.Errorf("after restart: %d", code)
	}
}

func TestServerBusyPort(t *testing.T) {
	log := &statusLog{}
	port := busyPort(t)
	s := newTestServer(t, port, log)
	err := s.Start()
	if err == nil {
		t.Fatal("no error on a busy port")
	}
	st := s.Status()
	if st.State != Error || st.Error != err.Error() || st.Port != port {
		t.Fatalf("status %+v", st)
	}
	// Stop clears the error.
	if err := s.Stop(); err != nil {
		t.Fatal(err)
	}
	if st := s.Status(); st.State != Stopped || st.Error != "" {
		t.Fatalf("after stop %+v", st)
	}
	if got := fmt.Sprint(log.states()); got != "[error stopped]" {
		t.Errorf("status events %s", got)
	}
}

func TestServerSetPortRunning(t *testing.T) {
	log := &statusLog{}
	a := freePort(t)
	s := newTestServer(t, a, log)
	if err := s.Start(); err != nil {
		t.Fatal(err)
	}
	if err := s.SetPort(a); err != nil { // same port: no-op
		t.Fatal(err)
	}
	b := freePort(t)
	if err := s.SetPort(b); err != nil {
		t.Fatal(err)
	}
	if st := s.Status(); st.State != Running || st.Port != b || st.URL != url(b, "/") {
		t.Fatalf("status %+v", st)
	}
	if code, _ := get(t, url(b, "/")); code != 200 {
		t.Errorf("new port: %d", code)
	}
	if code, _ := get(t, url(a, "/")); code != 0 {
		t.Errorf("old port still open: %d", code)
	}
	if got := fmt.Sprint(log.states()); got != "[running running]" {
		t.Errorf("status events %s", got)
	}
}

// A busy new port keeps the old listener.
func TestServerSetPortBusy(t *testing.T) {
	a := freePort(t)
	s := newTestServer(t, a, &statusLog{})
	if err := s.Start(); err != nil {
		t.Fatal(err)
	}
	busy := busyPort(t)
	if err := s.SetPort(busy); err == nil {
		t.Fatal("no error on a busy port")
	}
	if st := s.Status(); st.State != Running || st.Port != a || !strings.Contains(st.Error, "listen") {
		t.Fatalf("status %+v", st)
	}
	if code, _ := get(t, url(a, "/")); code != 200 {
		t.Errorf("old port closed: %d", code)
	}
	// A good port change clears the message.
	b := freePort(t)
	if err := s.SetPort(b); err != nil {
		t.Fatal(err)
	}
	if st := s.Status(); st.State != Running || st.Port != b || st.Error != "" {
		t.Fatalf("after a good port %+v", st)
	}
}

func TestServerSetPortStopped(t *testing.T) {
	log := &statusLog{}
	s := newTestServer(t, freePort(t), log)
	b := freePort(t)
	if err := s.SetPort(b); err != nil {
		t.Fatal(err)
	}
	if st := s.Status(); st.State != Stopped || st.Port != b {
		t.Fatalf("status %+v", st)
	}
	if code, _ := get(t, url(b, "/")); code != 0 {
		t.Errorf("serving while stopped: %d", code)
	}
	if err := s.Start(); err != nil {
		t.Fatal(err)
	}
	if code, _ := get(t, url(b, "/")); code != 200 {
		t.Errorf("start on new port: %d", code)
	}
}

// After a failed start, a new port starts the server.
func TestServerSetPortAfterError(t *testing.T) {
	s := newTestServer(t, busyPort(t), &statusLog{})
	if s.Start() == nil {
		t.Fatal("no error on a busy port")
	}
	b := freePort(t)
	if err := s.SetPort(b); err != nil {
		t.Fatal(err)
	}
	if st := s.Status(); st.State != Running || st.Port != b {
		t.Fatalf("status %+v", st)
	}
	if code, _ := get(t, url(b, "/")); code != 200 {
		t.Errorf("GET: %d", code)
	}
	// And a second busy port gives Error again on that port.
	s.Stop()
	s.SetPort(busyPort(t)) // stopped: only recorded
	if err := s.Start(); err == nil || s.Status().State != Error {
		t.Fatalf("status %+v", s.Status())
	}
	c := busyPort(t)
	if err := s.SetPort(c); err == nil || s.Status().State != Error || s.Status().Port != c {
		t.Fatalf("busy after error: %v %+v", err, s.Status())
	}
}

func TestServerSetPortInvalid(t *testing.T) {
	log := &statusLog{}
	s := newTestServer(t, freePort(t), log)
	before := s.Status()
	for _, p := range []int{0, 80, 1023, 65536} {
		if err := s.SetPort(p); err == nil {
			t.Errorf("port %d accepted", p)
		}
	}
	if s.Status() != before || len(log.states()) != 0 {
		t.Errorf("changed: %+v, %v", s.Status(), log.states())
	}
}

func TestServerDefaultsAndWarning(t *testing.T) {
	s := New(Options{Host: "my.pc", Port: 1})
	if st := s.Status(); st.Host != DefaultHost || st.Port != DefaultPort {
		t.Errorf("defaults %+v", st)
	}
	var mu sync.Mutex
	var logs []string
	port := freePort(t)
	s = New(Options{Host: "0.0.0.0", Port: port, Images: fakeImages, Logf: func(f string, a ...any) {
		mu.Lock()
		defer mu.Unlock()
		logs = append(logs, fmt.Sprintf(f, a...))
	}})
	t.Cleanup(func() { s.Stop() })
	if err := s.Start(); err != nil {
		t.Fatal(err)
	}
	if st := s.Status(); st.URL != url(port, "/") {
		t.Errorf("URL for 0.0.0.0: %q", st.URL)
	}
	mu.Lock()
	defer mu.Unlock()
	if len(logs) != 1 || !strings.Contains(logs[0], "network") {
		t.Errorf("logs %q", logs)
	}
}

func TestPageURL(t *testing.T) {
	for _, c := range []struct {
		host string
		want string
	}{
		{"127.0.0.1", "http://127.0.0.1:4747/"},
		{"0.0.0.0", "http://127.0.0.1:4747/"},
		{"::", "http://127.0.0.1:4747/"},
		{"192.168.1.5", "http://192.168.1.5:4747/"},
		{"::1", "http://[::1]:4747/"},
		{"bad", "http://127.0.0.1:4747/"},
	} {
		if got := PageURL(c.host, 4747); got != c.want {
			t.Errorf("%q: %q, want %q", c.host, got, c.want)
		}
	}
}

// Concurrent calls are safe under -race.
func TestServerConcurrent(t *testing.T) {
	s := newTestServer(t, freePort(t), &statusLog{})
	ports := []int{freePort(t), freePort(t)}
	var wg sync.WaitGroup
	for i := range 8 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			switch i % 4 {
			case 0:
				s.Start()
			case 1:
				s.SetPort(ports[i%2])
			case 2:
				s.Status()
			case 3:
				s.Stop()
			}
		}()
	}
	wg.Wait()
	s.Stop()
	if st := s.Status(); st.State != Stopped {
		t.Errorf("status %+v", st)
	}
}
