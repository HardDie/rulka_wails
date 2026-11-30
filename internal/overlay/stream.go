package overlay

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"strconv"
	"sync"
	"time"

	"rulka_wails/internal/roulette"
)

// EventsPath is the URL path of the state stream (ADR 015 §9).
const EventsPath = "/events"

// KeepAlive is the period of the time event (ADR 015 §9.5).
const KeepAlive = 15 * time.Second

// RetryMillis is the reconnect delay sent to EventSource.
const RetryMillis = 1000

// Source is the roulette service as the stream needs it.
// Subscribers must not call mutating methods from OnChange (ADR 006).
type Source interface {
	State() roulette.State
	Subscribe(roulette.Subscriber) (cancel func())
}

// Ticker returns the keep-alive channel and its stop function.
type Ticker func() (<-chan time.Time, func())

// StreamOptions configure NewStream.
type StreamOptions struct {
	// Now is the clock for at; nil is time.Now.
	Now func() time.Time
	// Tick builds each client's keep-alive ticker; nil is KeepAlive.
	Tick Ticker
	// Logf gets encode errors; nil discards them.
	Logf func(format string, args ...any)
}

// Stream serves GET /events: a state snapshot on connect, then a
// state event per service change and a time event per tick.
//
// Each client holds only its newest pending state, so a slow client
// never blocks the service. A stream ends when the client leaves or
// the request context is cancelled (Server.Stop cancels it).
type Stream struct {
	src  Source
	now  func() time.Time
	tick Ticker
	logf func(string, ...any)

	mu      sync.Mutex
	clients map[*mailbox]struct{}
	cancel  func()
}

// NewStream builds a stream of src.
func NewStream(src Source, o StreamOptions) *Stream {
	s := &Stream{src: src, now: o.Now, tick: o.Tick, logf: o.Logf, clients: map[*mailbox]struct{}{}}
	if s.now == nil {
		s.now = time.Now
	}
	if s.tick == nil {
		s.tick = func() (<-chan time.Time, func()) {
			t := time.NewTicker(KeepAlive)
			return t.C, t.Stop
		}
	}
	if s.logf == nil {
		s.logf = func(string, ...any) {}
	}
	return s
}

// Clients is the number of open streams.
func (s *Stream) Clients() int {
	s.mu.Lock()
	defer s.mu.Unlock()
	return len(s.clients)
}

// OnChange offers st to every client; it never blocks on one.
func (s *Stream) OnChange(st roulette.State) {
	m := newMessage(st)
	s.mu.Lock()
	defer s.mu.Unlock()
	for c := range s.clients {
		c.put(m)
	}
}

// join adds a client. The first one subscribes to the source.
func (s *Stream) join() *mailbox {
	c := newMailbox()
	s.mu.Lock()
	defer s.mu.Unlock()
	s.clients[c] = struct{}{}
	if s.cancel == nil {
		s.cancel = s.src.Subscribe(s)
	}
	return c
}

// leave removes a client. The last one unsubscribes.
func (s *Stream) leave(c *mailbox) {
	s.mu.Lock()
	defer s.mu.Unlock()
	delete(s.clients, c)
	if len(s.clients) == 0 && s.cancel != nil {
		s.cancel()
		s.cancel = nil
	}
}

func (s *Stream) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	h := w.Header()
	h.Set("Content-Type", "text/event-stream")
	h.Set("Cache-Control", "no-store")
	if r.Method == http.MethodHead {
		return
	}
	ctx := r.Context()
	rc := http.NewResponseController(w)
	// A write stuck on a slow client ends when the request is cancelled.
	stop := context.AfterFunc(ctx, func() { rc.SetWriteDeadline(time.Now()) })
	defer stop()

	c := s.join()
	defer s.leave(c)
	// Joined first, then the snapshot: no change is missed, and the
	// mailbox keeps whichever of the two is newer.
	c.put(newMessage(s.src.State()))
	tick, stopTick := s.tick()
	defer stopTick()

	if !s.write(w, rc, writeRetry) {
		return
	}
	var sent uint64
	first := true
	for {
		select {
		case <-ctx.Done():
			return
		case <-c.ready:
			m := c.take()
			if m == nil || (!first && m.version <= sent) {
				continue
			}
			body, err := m.json()
			if err != nil {
				s.logf("overlay: encode state: %v", err)
				continue
			}
			if !s.write(w, rc, func(w io.Writer) error { return writeState(w, body, s.now()) }) {
				return
			}
			sent, first = m.version, false
		case <-tick:
			if !s.write(w, rc, func(w io.Writer) error { return writeTime(w, s.now()) }) {
				return
			}
		}
	}
}

// write runs f and flushes; false when the client is gone.
func (s *Stream) write(w io.Writer, rc *http.ResponseController, f func(io.Writer) error) bool {
	if err := f(w); err != nil {
		return false
	}
	return rc.Flush() == nil
}

// ---- Mailbox ----

// message is one state; its JSON is built once, on first use, and
// shared by every client.
type message struct {
	version uint64
	st      roulette.State
	once    sync.Once
	body    []byte
	err     error
}

func newMessage(st roulette.State) *message {
	return &message{version: st.Version, st: st}
}

func (m *message) json() ([]byte, error) {
	m.once.Do(func() { m.body, m.err = json.Marshal(Sanitize(m.st)) })
	return m.body, m.err
}

// mailbox is a client's one-slot buffer (ADR 015 §10).
// A newer state replaces a pending one; an older one is dropped.
type mailbox struct {
	mu    sync.Mutex
	msg   *message
	ready chan struct{}
}

func newMailbox() *mailbox { return &mailbox{ready: make(chan struct{}, 1)} }

func (b *mailbox) put(m *message) {
	b.mu.Lock()
	if b.msg != nil && b.msg.version >= m.version {
		b.mu.Unlock()
		return
	}
	b.msg = m
	b.mu.Unlock()
	select {
	case b.ready <- struct{}{}:
	default:
	}
}

func (b *mailbox) take() *message {
	b.mu.Lock()
	defer b.mu.Unlock()
	m := b.msg
	b.msg = nil
	return m
}

// ---- SSE format ----

func writeRetry(w io.Writer) error {
	_, err := io.WriteString(w, "retry: "+strconv.Itoa(RetryMillis)+"\n\n")
	return err
}

// writeState writes a state event. body is a PageState JSON object
// without at; at is put first, set to now (ADR 015 §12.1).
func writeState(w io.Writer, body []byte, now time.Time) error {
	b := make([]byte, 0, len(body)+64)
	b = append(b, "event: state\ndata: {\"at\":"...)
	b = appendMillis(b, now)
	if len(body) > 2 { // body is "{...}" with at least one key
		b = append(b, ',')
	}
	b = append(b, body[1:]...)
	b = append(b, "\n\n"...)
	_, err := w.Write(b)
	return err
}

// writeTime writes a time event: {"at": now}.
func writeTime(w io.Writer, now time.Time) error {
	b := append([]byte("event: time\ndata: {\"at\":"), appendMillis(nil, now)...)
	b = append(b, "}\n\n"...)
	_, err := w.Write(b)
	return err
}

// appendMillis appends t as Unix ms, the scale of roulette.State.At.
func appendMillis(b []byte, t time.Time) []byte {
	return strconv.AppendFloat(b, float64(t.UnixMicro())/1000, 'f', -1, 64)
}
