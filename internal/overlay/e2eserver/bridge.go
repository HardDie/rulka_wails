package main

// The bridge (P5.1) lets the app window under `vite dev` talk to real
// Go: each session is a fresh app (roulette service, the bindings
// package, an overlay server) and the page reaches its bindings over
// HTTP instead of the Wails IPC. frontend/e2e/wails-bridge.ts is the
// page side. Test only: it runs in this command, on its own listener.
//
//	POST   /session                     new session: {id, folder, overlayPort}
//	DELETE /session/{id}                stop and remove it
//	POST   /s/{id}/call/{struct}/{name} a binding call; body: JSON args array
//	GET    /s/{id}/events               runtime events as SSE
//	GET    /s/{id}/img/{n}              the window's image handler

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"log"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"reflect"
	"strconv"
	"strings"
	"sync"

	wruntime "github.com/wailsapp/wails/v2/pkg/runtime"

	"rulka_wails/bindings"
	"rulka_wails/internal/global"
	"rulka_wails/internal/media"
	"rulka_wails/internal/overlay"
	"rulka_wails/internal/roulette"
)

// Event is one runtime event as the page gets it: EventsEmit's name and data.
type Event struct {
	Name string `json:"name"`
	Data []any  `json:"data"`
}

// hub is a bindings.Runtime: events go to every SSE client, the folder
// picker answers the session's picture folder.
type hub struct {
	folder string

	mu        sync.Mutex
	clients   map[chan []byte]struct{}
	clipboard string
}

func newHub(folder string) *hub {
	return &hub{folder: folder, clients: map[chan []byte]struct{}{}}
}

// EventsEmit never blocks the service: a full client loses the event.
func (h *hub) EventsEmit(name string, data ...any) {
	b, err := json.Marshal(Event{Name: name, Data: data})
	if err != nil {
		log.Printf("bridge event %s: %v", name, err)
		return
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	for c := range h.clients {
		select {
		case c <- b:
		default:
			log.Printf("bridge: client full, %s dropped", name)
		}
	}
}

func (h *hub) OpenDirectoryDialog(wruntime.OpenDialogOptions) (string, error) {
	return h.folder, nil
}

// OpenFileDialog picks the first image of the folder.
func (h *hub) OpenFileDialog(wruntime.OpenDialogOptions) (string, error) {
	return filepath.Join(h.folder, "img01.png"), nil
}

func (h *hub) ClipboardSetText(text string) error {
	h.mu.Lock()
	defer h.mu.Unlock()
	h.clipboard = text
	return nil
}

func (h *hub) add() chan []byte {
	c := make(chan []byte, 1024)
	h.mu.Lock()
	h.clients[c] = struct{}{}
	h.mu.Unlock()
	return c
}

func (h *hub) remove(c chan []byte) {
	h.mu.Lock()
	delete(h.clients, c)
	h.mu.Unlock()
}

// serveEvents is the SSE stream. The client is registered before the
// headers go out, so the page's EventSource "open" means no event is lost.
func (h *hub) serveEvents(w http.ResponseWriter, r *http.Request) {
	fl, ok := w.(http.Flusher)
	if !ok {
		http.Error(w, "no streaming", http.StatusInternalServerError)
		return
	}
	c := h.add()
	defer h.remove(c)
	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(http.StatusOK)
	fl.Flush()
	for {
		select {
		case <-r.Context().Done():
			return
		case b := <-c:
			if _, err := fmt.Fprintf(w, "data: %s\n\n", b); err != nil {
				return
			}
			fl.Flush()
		}
	}
}

// session is one app: what app.go builds, on files in its own folder.
type session struct {
	dir     string
	folder  string
	hub     *hub
	svc     *roulette.Service
	srv     *overlay.Server
	images  http.Handler
	cancel  func()
	targets map[string]any
}

// newSession builds an app with n images in dir/pictures and its
// settings in dir/config; the overlay is off, set to port.
func newSession(dir string, page fs.FS, port, n int) (*session, error) {
	folder := filepath.Join(dir, "pictures")
	conf := filepath.Join(dir, "config")
	for _, d := range []string{folder, conf} {
		if err := os.MkdirAll(d, 0o755); err != nil {
			return nil, err
		}
	}
	if err := writeImages(folder, n); err != nil {
		return nil, err
	}
	h := newHub(folder)
	svc := roulette.New(roulette.Options{Config: fastConfig()})
	images := media.Handler(func(id int) (string, bool) {
		e, ok := svc.Entry(id)
		return e.Path, ok
	})
	ov := overlay.Settings{Enabled: false, Port: port, Host: overlay.DefaultHost}
	srv := overlay.New(overlay.Options{
		Host:     ov.Host,
		Port:     ov.Port,
		Images:   images,
		Sounds:   media.SoundHandler(bindings.SoundLookup(svc)),
		Page:     page,
		Source:   svc,
		OnStatus: bindings.OverlayStatus(h),
		Logf:     log.Printf,
	})
	// A missing global.json is a first start. The tests expect Russian,
	// so the session does not depend on the OS language.
	lang, _ := global.Open(filepath.Join(conf, global.FileName), global.RU)
	s := &session{
		dir:    dir,
		folder: folder,
		hub:    h,
		svc:    svc,
		srv:    srv,
		images: images,
		cancel: bindings.Forward(svc, h),
		targets: map[string]any{
			"Roulette": bindings.NewRoulette(svc, h),
			"Settings": bindings.NewSettings(svc, lang, srv, ov, bindings.SettingsPaths{
				Config:  filepath.Join(conf, "config.json"),
				Overlay: filepath.Join(conf, overlay.FileName),
			}, h),
			"Overlay": bindings.NewOverlay(srv, h),
		},
	}
	return s, nil
}

func (s *session) close() {
	s.cancel()
	_ = s.srv.Stop()
	s.svc.Close()
	_ = os.RemoveAll(s.dir)
}

// errNoMethod: the struct or method is not bound.
var errNoMethod = errors.New("no such binding")

var errorType = reflect.TypeFor[error]()

// call runs target.method with JSON args, as the Wails IPC does: each
// argument decodes into its parameter type; a non-nil last error is
// the call's error, the first other result is its value.
func call(target any, method string, args []json.RawMessage) (any, error) {
	m := reflect.ValueOf(target).MethodByName(method)
	if !m.IsValid() {
		return nil, fmt.Errorf("%w: %s", errNoMethod, method)
	}
	t := m.Type()
	if len(args) != t.NumIn() {
		return nil, fmt.Errorf("%s: %d args, want %d", method, len(args), t.NumIn())
	}
	in := make([]reflect.Value, len(args))
	for i, a := range args {
		p := reflect.New(t.In(i))
		if err := json.Unmarshal(a, p.Interface()); err != nil {
			return nil, fmt.Errorf("%s arg %d: %w", method, i+1, err)
		}
		in[i] = p.Elem()
	}
	var result any
	for _, v := range m.Call(in) {
		if v.Type() == errorType {
			if !v.IsNil() {
				return result, v.Interface().(error)
			}
			continue
		}
		if result == nil {
			result = v.Interface()
		}
	}
	return result, nil
}

// reply is a call's answer; Error set means the promise rejects with it.
type reply struct {
	Result any    `json:"result"`
	Error  string `json:"error,omitempty"`
}

// bridge holds the sessions.
type bridge struct {
	root   string
	page   fs.FS
	images int

	mu       sync.Mutex
	next     int
	sessions map[string]*session
}

func newBridge(root string, page fs.FS, images int) *bridge {
	return &bridge{root: root, page: page, images: images, sessions: map[string]*session{}}
}

func (b *bridge) get(id string) (*session, bool) {
	b.mu.Lock()
	defer b.mu.Unlock()
	s, ok := b.sessions[id]
	return s, ok
}

func (b *bridge) closeAll() {
	b.mu.Lock()
	defer b.mu.Unlock()
	for id, s := range b.sessions {
		s.close()
		delete(b.sessions, id)
	}
}

// freePort is a port nothing listens on now, for the session's overlay.
func freePort() (int, error) {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return 0, err
	}
	defer ln.Close()
	return ln.Addr().(*net.TCPAddr).Port, nil
}

func writeJSON(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	_ = json.NewEncoder(w).Encode(v)
}

// Handler serves the bridge. Any origin may call it: the app page
// comes from the Vite port.
func (b *bridge) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("POST /session", func(w http.ResponseWriter, _ *http.Request) {
		b.mu.Lock()
		b.next++
		id := strconv.Itoa(b.next)
		b.mu.Unlock()
		port, err := freePort()
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		s, err := newSession(filepath.Join(b.root, "s"+id), b.page, port, b.images)
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		b.mu.Lock()
		b.sessions[id] = s
		b.mu.Unlock()
		writeJSON(w, map[string]any{"id": id, "folder": s.folder, "overlayPort": port})
	})
	mux.HandleFunc("DELETE /session/{id}", func(w http.ResponseWriter, r *http.Request) {
		b.mu.Lock()
		s, ok := b.sessions[r.PathValue("id")]
		delete(b.sessions, r.PathValue("id"))
		b.mu.Unlock()
		if ok {
			s.close()
		}
		w.WriteHeader(http.StatusNoContent)
	})
	mux.HandleFunc("POST /s/{id}/call/{target}/{method}", func(w http.ResponseWriter, r *http.Request) {
		s, ok := b.get(r.PathValue("id"))
		if !ok {
			http.NotFound(w, r)
			return
		}
		target, ok := s.targets[r.PathValue("target")]
		if !ok {
			http.NotFound(w, r)
			return
		}
		body, err := io.ReadAll(r.Body)
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		var args []json.RawMessage
		if len(strings.TrimSpace(string(body))) > 0 {
			if err := json.Unmarshal(body, &args); err != nil {
				http.Error(w, err.Error(), http.StatusBadRequest)
				return
			}
		}
		res, err := call(target, r.PathValue("method"), args)
		if errors.Is(err, errNoMethod) {
			http.Error(w, err.Error(), http.StatusNotFound)
			return
		}
		out := reply{Result: res}
		if err != nil {
			out.Error = err.Error()
		}
		writeJSON(w, out)
	})
	mux.HandleFunc("GET /s/{id}/events", func(w http.ResponseWriter, r *http.Request) {
		s, ok := b.get(r.PathValue("id"))
		if !ok {
			http.NotFound(w, r)
			return
		}
		s.hub.serveEvents(w, r)
	})
	mux.HandleFunc("GET /s/{id}/img/{n}", func(w http.ResponseWriter, r *http.Request) {
		s, ok := b.get(r.PathValue("id"))
		if !ok {
			http.NotFound(w, r)
			return
		}
		r2 := r.Clone(r.Context())
		r2.URL.Path = media.Prefix + r.PathValue("n")
		s.images.ServeHTTP(w, r2)
	})
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		if r.Method == http.MethodOptions {
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, DELETE")
			w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
			w.WriteHeader(http.StatusNoContent)
			return
		}
		mux.ServeHTTP(w, r)
	})
}
