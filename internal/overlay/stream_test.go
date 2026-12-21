package overlay

import (
	"bufio"
	"bytes"
	"cmp"
	"encoding/json"
	"io"
	"math"
	"net"
	"net/http"
	"net/http/httptest"
	"reflect"
	"slices"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	"rulka_wails/internal/config"
	"rulka_wails/internal/content"
	"rulka_wails/internal/roulette"
)

// fakeNow is the stream clock in tests: 1700000000123.456 ms.
var fakeNow = time.Unix(1700000000, 123456000)

const fakeAt = "1700000000123.456"

func nowFake() time.Time { return fakeNow }

// fakeSource is a Source whose changes the test drives, delivered
// synchronously like roulette.Service does.
type fakeSource struct {
	mu   sync.Mutex
	st   roulette.State
	subs map[int]roulette.Subscriber
	next int
}

func newFakeSource(st roulette.State) *fakeSource {
	return &fakeSource{st: st, subs: map[int]roulette.Subscriber{}}
}

func (f *fakeSource) State() roulette.State {
	f.mu.Lock()
	defer f.mu.Unlock()
	return f.st
}

func (f *fakeSource) Subscribe(s roulette.Subscriber) func() {
	f.mu.Lock()
	defer f.mu.Unlock()
	id := f.next
	f.next++
	f.subs[id] = s
	return func() {
		f.mu.Lock()
		defer f.mu.Unlock()
		delete(f.subs, id)
	}
}

func (f *fakeSource) subscribers() int {
	f.mu.Lock()
	defer f.mu.Unlock()
	return len(f.subs)
}

// set stores st with the next version and sends it to subscribers.
func (f *fakeSource) set(st roulette.State) roulette.State {
	f.mu.Lock()
	st.Version = f.st.Version + 1
	f.st = st
	subs := slices.Collect(func(yield func(roulette.Subscriber) bool) {
		for _, s := range f.subs {
			if !yield(s) {
				return
			}
		}
	})
	f.mu.Unlock()
	for _, s := range subs {
		s.OnChange(st)
	}
	return st
}

// pathState has file paths, lastFolder and at that must not leak.
func pathState() roulette.State {
	return roulette.State{
		Version:    1,
		At:         42,
		LastFolder: "/home/u/secret",
		Items: []roulette.Entry{
			{ID: 1, Item: content.Item{Name: "a", Path: "/home/u/secret/a.png", Width: 10, Height: 20}},
		},
		Strip: roulette.Strip{
			Cells:    []roulette.Cell{{Item: 2}},
			Retained: []roulette.Entry{{ID: 2, Item: content.Item{Name: "b", Path: "/home/u/b.png"}}},
		},
	}
}

// ---- SSE client ----

type sseEvent struct {
	name, data, retry string
}

type sseClient struct {
	body io.Closer
	ch   chan sseEvent
	// wait bounds the time for one event; 0 means 3 s.
	wait time.Duration
}

// readSSE parses events from r until EOF; then ch is closed.
func readSSE(r io.ReadCloser) *sseClient {
	c := &sseClient{body: r, ch: make(chan sseEvent, 64)}
	go func() {
		defer close(c.ch)
		br := bufio.NewReaderSize(r, 1<<16)
		var ev sseEvent
		for {
			line, err := br.ReadString('\n')
			if err != nil {
				return
			}
			line = strings.TrimSuffix(line, "\n")
			switch {
			case line == "":
				c.ch <- ev
				ev = sseEvent{}
			case strings.HasPrefix(line, "event: "):
				ev.name = line[7:]
			case strings.HasPrefix(line, "data: "):
				ev.data = line[6:]
			case strings.HasPrefix(line, "retry: "):
				ev.retry = line[7:]
			}
		}
	}()
	return c
}

func dialSSE(t *testing.T, port int) *sseClient {
	t.Helper()
	resp, err := http.Get(url(port, EventsPath))
	if err != nil {
		t.Fatal(err)
	}
	if resp.StatusCode != 200 || resp.Header.Get("Content-Type") != "text/event-stream" ||
		resp.Header.Get("Cache-Control") != "no-store" {
		t.Fatalf("GET /events: %d %v", resp.StatusCode, resp.Header)
	}
	c := readSSE(resp.Body)
	t.Cleanup(c.close)
	if ev := c.next(t); ev.retry != "1000" || ev.name != "" {
		t.Fatalf("first block %+v", ev)
	}
	return c
}

func (c *sseClient) close() { c.body.Close() }

func (c *sseClient) next(t *testing.T) sseEvent {
	t.Helper()
	select {
	case ev, ok := <-c.ch:
		if !ok {
			t.Fatal("stream closed")
		}
		return ev
	case <-time.After(cmp.Or(c.wait, 3*time.Second)):
		t.Fatal("no event")
	}
	return sseEvent{}
}

// state reads the next event, which must be a state; it returns the
// decoded JSON.
func (c *sseClient) state(t *testing.T) map[string]any {
	t.Helper()
	ev := c.next(t)
	if ev.name != "state" {
		t.Fatalf("event %q, want state", ev.name)
	}
	var m map[string]any
	if err := json.Unmarshal([]byte(ev.data), &m); err != nil {
		t.Fatalf("bad JSON %v: %.200s", err, ev.data)
	}
	return m
}

// closed waits for the end of the stream.
func (c *sseClient) closed(t *testing.T, within time.Duration) {
	t.Helper()
	deadline := time.After(within)
	for {
		select {
		case _, ok := <-c.ch:
			if !ok {
				return
			}
		case <-deadline:
			t.Fatal("stream still open")
		}
	}
}

func version(m map[string]any) uint64 { return uint64(m["version"].(float64)) }

func streamServer(t *testing.T, src Source, tick Ticker) (*Server, int) {
	t.Helper()
	port := freePort(t)
	s := New(Options{Host: "127.0.0.1", Port: port, Images: fakeImages, Page: testPage(), Source: src, Now: nowFake, Tick: tick})
	t.Cleanup(func() { s.Stop() })
	if err := s.Start(); err != nil {
		t.Fatal(err)
	}
	return s, port
}

func waitFor(t *testing.T, what string, ok func() bool) {
	t.Helper()
	for range 300 {
		if ok() {
			return
		}
		time.Sleep(10 * time.Millisecond)
	}
	t.Fatal("timeout: " + what)
}

// ---- Sanitize ----

func jsonKeys(t *testing.T, v any) []string {
	t.Helper()
	b, err := json.Marshal(v)
	if err != nil {
		t.Fatal(err)
	}
	var m map[string]json.RawMessage
	if err := json.Unmarshal(b, &m); err != nil {
		t.Fatal(err)
	}
	keys := slices.Sorted(func(yield func(string) bool) {
		for k := range m {
			if !yield(k) {
				return
			}
		}
	})
	return keys
}

func TestSanitize(t *testing.T) {
	st := pathState()
	p := Sanitize(st)
	b, err := json.Marshal(p)
	if err != nil {
		t.Fatal(err)
	}
	s := string(b)
	for _, bad := range []string{`"path"`, `"lastFolder"`, `"at"`, "secret", ".png"} {
		if strings.Contains(s, bad) {
			t.Errorf("%s in %s", bad, s)
		}
	}
	for _, want := range []string{`"items":[{"id":1,"name":"a","width":10,"height":20}]`, `"retained":[{"id":2,"name":"b"`, `"cells":[{"item":2`} {
		if !strings.Contains(s, want) {
			t.Errorf("no %s in %s", want, s)
		}
	}
	if st.Items[0].Path == "" || st.LastFolder == "" || st.Strip.Retained[0].Path == "" {
		t.Error("input changed")
	}
	// Every other State key is streamed: new fields cannot get lost.
	want := slices.DeleteFunc(jsonKeys(t, st), func(k string) bool { return k == "at" || k == "lastFolder" })
	if got := jsonKeys(t, p); !reflect.DeepEqual(got, want) {
		t.Errorf("keys %v, want %v", got, want)
	}
	if got, want := jsonKeys(t, p.Strip), jsonKeys(t, st.Strip); !reflect.DeepEqual(got, want) {
		t.Errorf("strip keys %v, want %v", got, want)
	}
}

func TestSanitizeSoundFiles(t *testing.T) {
	st := pathState()
	st.Config = config.Default()
	st.Config.CustomSounds[0].FilePath = "/home/secret/tick.mp3"
	p := Sanitize(st)
	b, _ := json.Marshal(p)
	if strings.Contains(string(b), "secret") {
		t.Errorf("sound path streamed: %s", b)
	}
	if got := p.Config.CustomSounds[0].FilePath; got != FileKey("/home/secret/tick.mp3") || len(got) != 16 {
		t.Errorf("file key = %q", got)
	}
	if p.Config.CustomSounds[1].FilePath != "" {
		t.Error("an empty path got a key")
	}
	if FileKey("/a.mp3") == FileKey("/b.mp3") {
		t.Error("two paths, one key")
	}
	if st.Config.CustomSounds[0].FilePath != "/home/secret/tick.mp3" {
		t.Error("input changed")
	}
	if p.Config.CellWidth != st.Config.CellWidth || p.Config.CustomSounds[0].Volume != 1 {
		t.Error("other config fields changed")
	}
}

func TestSanitizeEmpty(t *testing.T) {
	b, _ := json.Marshal(Sanitize(roulette.State{}))
	if !strings.Contains(string(b), `"items":[]`) || !strings.Contains(string(b), `"retained":[]`) {
		t.Errorf("nil lists not []: %s", b)
	}
}

// ---- SSE format ----

func TestWriteFormat(t *testing.T) {
	var b bytes.Buffer
	writeRetry(&b)
	writeState(&b, []byte(`{"version":3}`), fakeNow)
	writeState(&b, []byte(`{}`), fakeNow)
	writeTime(&b, fakeNow)
	want := "retry: 1000\n\n" +
		"event: state\ndata: {\"at\":" + fakeAt + ",\"version\":3}\n\n" +
		"event: state\ndata: {\"at\":" + fakeAt + "}\n\n" +
		"event: time\ndata: {\"at\":" + fakeAt + "}\n\n"
	if b.String() != want {
		t.Errorf("got\n%q\nwant\n%q", b.String(), want)
	}
}

// ---- Mailbox ----

func TestMailboxLatestOnly(t *testing.T) {
	b := newMailbox()
	if b.take() != nil {
		t.Fatal("empty mailbox not nil")
	}
	for v := uint64(1); v <= 3; v++ {
		b.put(newMessage(roulette.State{Version: v}))
	}
	b.put(newMessage(roulette.State{Version: 2})) // older: dropped
	if len(b.ready) != 1 {
		t.Errorf("ready %d", len(b.ready))
	}
	if m := b.take(); m == nil || m.version != 3 {
		t.Fatalf("take %+v", m)
	}
	if b.take() != nil {
		t.Error("taken twice")
	}
}

// ---- Stream over a real listener ----

// Two clients get the same snapshot and the same change events, with
// no paths; the version grows.
func TestStreamTwoClients(t *testing.T) {
	src := newFakeSource(pathState())
	_, port := streamServer(t, src, nil)
	a, b := dialSSE(t, port), dialSSE(t, port)
	sa, sb := a.state(t), b.state(t)
	if !reflect.DeepEqual(sa, sb) || version(sa) != 1 {
		t.Fatalf("snapshots differ: %v / %v", sa, sb)
	}
	if sa["at"] != 1700000000123.456 {
		t.Errorf("at %v", sa["at"])
	}
	next := pathState()
	next.Loading = true
	src.set(next)
	ea, eb := a.next(t), b.next(t)
	if ea != eb || ea.name != "state" {
		t.Fatalf("events differ: %+v / %+v", ea, eb)
	}
	for _, bad := range []string{`"path"`, `"lastFolder"`, "secret"} {
		if strings.Contains(ea.data, bad) {
			t.Errorf("%s in stream: %s", bad, ea.data)
		}
	}
	if !strings.HasPrefix(ea.data, `{"at":`+fakeAt+`,"version":2,`) || !strings.Contains(ea.data, `"loading":true`) {
		t.Errorf("data %.200s", ea.data)
	}
}

// The real service: a change reaches both clients in order.
func TestStreamService(t *testing.T) {
	svc := roulette.New(roulette.Options{Config: config.Default()})
	defer svc.Close()
	_, port := streamServer(t, svc, nil)
	a, b := dialSSE(t, port), dialSSE(t, port)
	v0 := version(a.state(t))
	if version(b.state(t)) != v0 || v0 != svc.State().Version {
		t.Fatal("snapshot version")
	}
	c := svc.State().Config
	c.StartRotation = 90
	svc.ApplyConfig(c)
	c.CellGap = 20
	svc.ApplyConfig(c)
	for _, c := range []*sseClient{a, b} {
		got := version(c.state(t))
		if got != v0+2 { // the mailbox may skip v0+1
			if got != v0+1 || version(c.state(t)) != v0+2 {
				t.Errorf("versions after %d", got)
			}
		}
	}
}

// A client that reconnects gets a fresh snapshot, also after a
// server restart.
func TestStreamReconnect(t *testing.T) {
	src := newFakeSource(pathState())
	s, port := streamServer(t, src, nil)
	a := dialSSE(t, port)
	a.state(t)
	a.close()
	waitFor(t, "client left", func() bool { return src.subscribers() == 0 })
	src.set(pathState())
	if v := version(dialSSE(t, port).state(t)); v != 2 {
		t.Errorf("reconnect version %d", v)
	}
	s.Stop()
	src.set(pathState())
	if err := s.Start(); err != nil {
		t.Fatal(err)
	}
	if v := version(dialSSE(t, port).state(t)); v != 3 {
		t.Errorf("after restart version %d", v)
	}
}

// Stop ends open streams at once, not after ShutdownTimeout.
func TestStreamStopClosesStreams(t *testing.T) {
	src := newFakeSource(pathState())
	s, port := streamServer(t, src, nil)
	a, b := dialSSE(t, port), dialSSE(t, port)
	a.state(t)
	b.state(t)
	start := time.Now()
	if err := s.Stop(); err != nil {
		t.Fatal(err)
	}
	if d := time.Since(start); d > ShutdownTimeout/2 {
		t.Errorf("Stop took %v", d)
	}
	a.closed(t, time.Second)
	b.closed(t, time.Second)
	waitFor(t, "unsubscribed", func() bool { return src.subscribers() == 0 })
}

// A port change ends the old port's streams; the client reconnects on
// the new port.
func TestStreamPortChange(t *testing.T) {
	src := newFakeSource(pathState())
	s, port := streamServer(t, src, nil)
	a := dialSSE(t, port)
	a.state(t)
	p2 := freePort(t)
	start := time.Now()
	if err := s.SetPort(p2); err != nil {
		t.Fatal(err)
	}
	if d := time.Since(start); d > ShutdownTimeout/2 {
		t.Errorf("SetPort took %v", d)
	}
	a.closed(t, time.Second)
	if v := version(dialSSE(t, p2).state(t)); v != 1 {
		t.Errorf("version %d", v)
	}
}

// The keep-alive tick sends a time event with the server clock.
func TestStreamKeepAlive(t *testing.T) {
	tick := make(chan time.Time)
	stopped := make(chan struct{}, 1)
	src := newFakeSource(pathState())
	_, port := streamServer(t, src, func() (<-chan time.Time, func()) {
		return tick, func() { stopped <- struct{}{} }
	})
	a := dialSSE(t, port)
	a.state(t)
	tick <- time.Now()
	if ev := a.next(t); ev.name != "time" || ev.data != `{"at":`+fakeAt+`}` {
		t.Errorf("time event %+v", ev)
	}
	a.close()
	select {
	case <-stopped:
	case <-time.After(3 * time.Second):
		t.Error("ticker not stopped")
	}
}

// A client that does not read never blocks the source; when it reads
// again it gets the newest state, older ones dropped.
func TestStreamSlowClient(t *testing.T) {
	big := pathState()
	big.Items = make([]roulette.Entry, 2000)
	for i := range big.Items {
		big.Items[i] = roulette.Entry{ID: i + 1, Item: content.Item{Name: strings.Repeat("n", 100)}}
	}
	src := newFakeSource(big)
	_, port := streamServer(t, src, nil)

	conn, err := net.Dial("tcp", net.JoinHostPort("127.0.0.1", strconv.Itoa(port)))
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close()
	conn.(*net.TCPConn).SetReadBuffer(4096)
	io.WriteString(conn, "GET /events HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n")
	waitFor(t, "client joined", func() bool { return src.subscribers() == 1 })

	const n = 300 // about 60 MB in total, far more than socket buffers
	start := time.Now()
	for range n {
		src.set(big)
	}
	if d := time.Since(start); d > 2*time.Second {
		t.Errorf("source blocked for %v", d)
	}
	// Back-pressure is proven; now read fast. On Linux a 4 KB window with
	// delayed ACKs moves a 200 KB event in 40 ms steps, past the 3 s wait.
	conn.(*net.TCPConn).SetReadBuffer(1 << 20)

	resp, err := http.ReadResponse(bufio.NewReader(conn), nil)
	if err != nil {
		t.Fatal(err)
	}
	// Not c.close: a raw chunked body drains to EOF on Close; the
	// deferred conn.Close ends it.
	c := readSSE(resp.Body)
	c.wait = 15 * time.Second // slow CI runners
	if ev := c.next(t); ev.retry != "1000" {
		t.Fatalf("first %+v", ev)
	}
	got := 0
	for {
		m := c.state(t)
		got++
		if version(m) == n+1 {
			break
		}
	}
	if got >= n {
		t.Errorf("%d states delivered, none dropped", got)
	}
}

// HEAD gives the headers only; no Source means no /events route.
func TestStreamHEADAndNoSource(t *testing.T) {
	src := newFakeSource(pathState())
	h := Handler(fakeImages, nil, nil, NewStream(src, StreamOptions{}))
	rec := do(h, "HEAD", EventsPath, "")
	if rec.Code != 200 || rec.Header().Get("Content-Type") != "text/event-stream" || rec.Body.Len() != 0 {
		t.Errorf("HEAD: %d %v %q", rec.Code, rec.Header(), rec.Body.String())
	}
	if src.subscribers() != 0 {
		t.Error("HEAD subscribed")
	}
	if rec := do(Handler(fakeImages, nil, nil, nil), "GET", EventsPath, ""); rec.Code != 404 {
		t.Errorf("no source: %d", rec.Code)
	}
	if rec := do(h, "POST", EventsPath, ""); rec.Code != 405 {
		t.Errorf("POST: %d", rec.Code)
	}
	if rec := do(h, "GET", EventsPath+"/x", ""); rec.Code != 404 {
		t.Errorf("subpath: %d", rec.Code)
	}
}

// A state that cannot be encoded is logged and skipped; the stream
// goes on.
func TestStreamEncodeError(t *testing.T) {
	bad := pathState()
	bad.Spin = &roulette.Spin{StartedAt: math.NaN()}
	src := newFakeSource(bad)
	var mu sync.Mutex
	var logs []string
	st := NewStream(src, StreamOptions{Now: nowFake, Logf: func(f string, a ...any) {
		mu.Lock()
		defer mu.Unlock()
		logs = append(logs, f)
	}})
	srv := httptest.NewServer(st)
	defer srv.Close()
	resp, err := http.Get(srv.URL)
	if err != nil {
		t.Fatal(err)
	}
	c := readSSE(resp.Body)
	defer c.close()
	c.next(t) // retry
	waitFor(t, "logged", func() bool {
		mu.Lock()
		defer mu.Unlock()
		return len(logs) == 1
	})
	src.set(pathState())
	if m := c.state(t); version(m) != 2 {
		t.Errorf("version %d", version(m))
	}
	if st.Clients() != 1 {
		t.Errorf("clients %d", st.Clients())
	}
}

// Defaults: system clock and a real KeepAlive ticker.
func TestNewStreamDefaults(t *testing.T) {
	s := NewStream(newFakeSource(roulette.State{}), StreamOptions{})
	if d := time.Since(s.now()); d < 0 || d > time.Minute {
		t.Errorf("now %v", d)
	}
	ch, stop := s.tick()
	stop()
	if ch == nil {
		t.Error("nil ticker")
	}
	s.logf("ignored %d", 1)
}
