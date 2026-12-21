package overlay

import (
	"context"
	"errors"
	"fmt"
	"io/fs"
	"net"
	"net/http"
	"strconv"
	"sync"
	"time"
)

// State is the server state shown by the status dot (P4.5).
type State string

const (
	Stopped State = "stopped"
	Running State = "running"
	Error   State = "error"
)

// Status is a snapshot of the server.
type Status struct {
	State State  `json:"state"`
	Host  string `json:"host"`
	Port  int    `json:"port"`
	// URL is the page URL for OBS; an unspecified host shows 127.0.0.1.
	URL string `json:"url"`
	// Error is the last start or port-change failure; empty when fine.
	Error string `json:"error"`
}

// ShutdownTimeout bounds Stop's wait for open requests.
const ShutdownTimeout = 2 * time.Second

// Options build a Server.
type Options struct {
	// Host and Port to listen on; bad values become the defaults.
	Host string
	Port int
	// Images is the media handler, the same instance as the window's.
	Images http.Handler
	// Sounds is the sound file handler, the same instance as the window's.
	// May be nil.
	Sounds http.Handler
	// Page is the frontend build: PageFile and assets/. May be nil.
	Page fs.FS
	// Source is the roulette service for /events; nil: no stream.
	Source Source
	// Now and Tick are the stream's clock and keep-alive ticker;
	// nil is the system clock and KeepAlive (StreamOptions).
	Now  func() time.Time
	Tick Ticker
	// OnStatus, if set, gets every status change, outside the lock.
	OnStatus func(Status)
	// Logf, if set, gets warnings; default discards them.
	Logf func(format string, args ...any)
}

// Server is the overlay HTTP server. Its methods are safe for
// concurrent use.
type Server struct {
	handler  http.Handler
	onStatus func(Status)
	logf     func(string, ...any)

	mu     sync.Mutex
	host   string
	port   int
	srv    *http.Server
	status Status
}

// New builds a stopped Server.
func New(o Options) *Server {
	s := Settings{Host: o.Host, Port: o.Port}.Valid()
	logf := o.Logf
	if logf == nil {
		logf = func(string, ...any) {}
	}
	var events http.Handler
	if o.Source != nil {
		events = NewStream(o.Source, StreamOptions{Now: o.Now, Tick: o.Tick, Logf: logf})
	}
	srv := &Server{
		handler:  Handler(o.Images, o.Sounds, o.Page, events),
		onStatus: o.OnStatus,
		logf:     logf,
		host:     s.Host,
		port:     s.Port,
	}
	srv.status = srv.snapshot(Stopped, "")
	return srv
}

// Handler is the server's HTTP handler, for tests and embedding.
func (s *Server) Handler() http.Handler { return s.handler }

// Status is the current status.
func (s *Server) Status() Status {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.status
}

// Start listens on the host and port. Running already: no-op.
// A failure (busy port) sets status Error and is returned.
func (s *Server) Start() error {
	s.mu.Lock()
	if s.srv != nil {
		s.mu.Unlock()
		return nil
	}
	err := s.startLocked(s.port)
	st := s.status
	s.mu.Unlock()
	s.notify(st)
	return err
}

// Stop closes the listener, ends every /events stream and waits up to
// ShutdownTimeout for open requests. Stopped already: no-op. Status becomes Stopped.
func (s *Server) Stop() error {
	s.mu.Lock()
	srv := s.srv
	s.srv = nil
	changed := srv != nil || s.status.State != Stopped
	s.status = s.snapshot(Stopped, "")
	st := s.status
	s.mu.Unlock()
	var err error
	if srv != nil {
		err = shutdown(srv)
	}
	if changed {
		s.notify(st)
	}
	return err
}

// SetPort changes the port.
//   - Stopped: the port is kept for the next Start.
//   - Running: the new port opens first, then the old one closes.
//     If the new port fails, the old listener keeps running; the
//     status stays Running with the failure in Error.
//   - Error (start failed): it tries to start on the new port.
//
// A port outside PortMin..PortMax is an error and changes nothing.
func (s *Server) SetPort(port int) error {
	if !ValidPort(port) {
		return fmt.Errorf("port %d outside %d-%d", port, PortMin, PortMax)
	}
	s.mu.Lock()
	var err error
	var old *http.Server
	switch {
	case s.srv != nil && port == s.port:
		s.mu.Unlock()
		return nil
	case s.srv != nil:
		old = s.srv
		if err = s.startLocked(port); err != nil {
			old = nil // keep the old listener; the message stays for the UI
			s.status = s.snapshot(Running, err.Error())
		}
	case s.status.State == Error:
		s.port = port
		err = s.startLocked(port)
	default:
		s.port = port
		s.status = s.snapshot(Stopped, "")
	}
	st := s.status
	s.mu.Unlock()
	if old != nil {
		if e := shutdown(old); e != nil {
			s.logf("overlay: close old port: %v", e)
		}
	}
	s.notify(st)
	return err
}

// startLocked listens on port and serves.
// Success: s.srv, s.port and status Running are set.
// Failure: status is Error with the message; s.srv and s.port stay.
func (s *Server) startLocked(port int) error {
	addr := net.JoinHostPort(s.host, strconv.Itoa(port))
	ln, err := net.Listen("tcp", addr)
	if err != nil {
		err = fmt.Errorf("overlay listen %s: %w", addr, err)
		s.status = s.snapshot(Error, err.Error())
		return err
	}
	if ip := net.ParseIP(s.host); !ip.IsLoopback() {
		s.logf("overlay: listening on %s, reachable from the network", addr)
	}
	srv := newHTTPServer(s.handler)
	go func() {
		if err := srv.Serve(ln); err != nil && !errors.Is(err, http.ErrServerClosed) {
			s.logf("overlay: serve %s: %v", addr, err)
		}
	}()
	s.srv = srv
	s.port = port
	s.status = s.snapshot(Running, "")
	return nil
}

func (s *Server) snapshot(state State, msg string) Status {
	return Status{State: state, Host: s.host, Port: s.port, URL: PageURL(s.host, s.port), Error: msg}
}

func (s *Server) notify(st Status) {
	if s.onStatus != nil {
		s.onStatus(st)
	}
}

// newHTTPServer builds an http.Server that, on Shutdown:
//   - cancels every request context, which ends /events streams
//     (ADR 015 §6.4); Shutdown would wait for them;
//   - closes connections that never sent a request. Shutdown would
//     wait up to 5 s for them; browsers open such preconnects.
func newHTTPServer(h http.Handler) *http.Server {
	var mu sync.Mutex
	fresh := map[net.Conn]bool{}
	closing := false
	base, cancel := context.WithCancel(context.Background())
	srv := &http.Server{
		Handler:           h,
		ReadHeaderTimeout: 10 * time.Second,
		BaseContext:       func(net.Listener) context.Context { return base },
		ConnState: func(c net.Conn, st http.ConnState) {
			mu.Lock()
			defer mu.Unlock()
			switch {
			case st == http.StateNew && closing:
				// Accepted just before the listener closed, reported
				// after the hook ran: Shutdown would wait for it.
				c.Close()
			case st == http.StateNew:
				fresh[c] = true
			default:
				delete(fresh, c)
			}
		},
	}
	// Runs after Shutdown closed the listener; a conn accepted just
	// before may still report StateNew later (see ConnState).
	srv.RegisterOnShutdown(func() {
		cancel()
		mu.Lock()
		defer mu.Unlock()
		closing = true
		for c := range fresh {
			c.Close()
		}
	})
	return srv
}

func shutdown(srv *http.Server) error {
	ctx, cancel := context.WithTimeout(context.Background(), ShutdownTimeout)
	defer cancel()
	if err := srv.Shutdown(ctx); err != nil {
		srv.Close()
		return err
	}
	return nil
}

// PageURL is the page URL for host and port. An unspecified host
// (0.0.0.0, ::) gives 127.0.0.1 (ADR 015 §7.3).
func PageURL(host string, port int) string {
	if ip := net.ParseIP(host); ip == nil || ip.IsUnspecified() {
		host = DefaultHost
	}
	return "http://" + net.JoinHostPort(host, strconv.Itoa(port)) + "/"
}
