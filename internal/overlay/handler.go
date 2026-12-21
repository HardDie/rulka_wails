// Package overlay serves the OBS Browser Source page over HTTP.
//
// It owns the HTTP server, its routes, the /events state stream and
// the overlay.json settings file. It has no Wails import. Design: ADR 015
// (docs/architecture/015-obs-overlay.md).
package overlay

import (
	"bytes"
	"io/fs"
	"net"
	"net/http"
	"strings"

	"rulka_wails/internal/media"
)

// PageFile is the overlay page in the frontend build (ADR 015 §2).
const PageFile = "overlay.html"

// AssetsPrefix is the URL path of the build's assets.
const AssetsPrefix = "/assets/"

// Handler serves the overlay routes, GET and HEAD only.
//
//	/          PageFile from page
//	/assets/*  files under assets/ in page
//	/img/{id}    images, passed to the media handler
//	/sound/{id}  the user's sound files, passed to sounds (ADR 022)
//	/events      the state stream, passed to events
//
// Other paths are 404, other methods 405.
// A Host header that is not an IP literal or localhost is 403.
// page may be nil: then / is 503 and /assets/* 404.
// sounds and events may be nil: then their paths are 404.
func Handler(images, sounds http.Handler, page fs.FS, events http.Handler) http.Handler {
	return &handler{images: images, sounds: sounds, page: page, events: events}
}

type handler struct {
	images http.Handler
	sounds http.Handler
	page   fs.FS
	events http.Handler
}

func (h *handler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if !HostAllowed(r.Host) {
		http.Error(w, "forbidden host", http.StatusForbidden)
		return
	}
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		w.Header().Set("Allow", "GET, HEAD")
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	w.Header().Set("X-Content-Type-Options", "nosniff")
	p := r.URL.Path
	switch {
	case p == "/":
		h.servePage(w, r)
	case strings.HasPrefix(p, AssetsPrefix):
		h.serveFile(w, r, strings.TrimPrefix(p, "/"))
	case strings.HasPrefix(p, media.Prefix) && digits(strings.TrimPrefix(p, media.Prefix)):
		h.images.ServeHTTP(w, r)
	case strings.HasPrefix(p, media.SoundPrefix) && soundID(strings.TrimPrefix(p, media.SoundPrefix)) && h.sounds != nil:
		h.sounds.ServeHTTP(w, r)
	case p == EventsPath && h.events != nil:
		h.events.ServeHTTP(w, r)
	default:
		http.NotFound(w, r)
	}
}

// HostAllowed reports whether a Host header names an IP literal or
// localhost, with or without a port. Other names are refused to block
// DNS rebinding (ADR 015 §8.4).
func HostAllowed(host string) bool {
	if h, _, err := net.SplitHostPort(host); err == nil {
		host = h
	}
	host = strings.TrimSuffix(strings.TrimPrefix(host, "["), "]")
	if strings.EqualFold(host, "localhost") {
		return true
	}
	return net.ParseIP(host) != nil
}

func (h *handler) servePage(w http.ResponseWriter, r *http.Request) {
	if h.page == nil {
		http.Error(w, "overlay page not built", http.StatusServiceUnavailable)
		return
	}
	if _, err := fs.Stat(h.page, PageFile); err != nil {
		http.Error(w, "overlay page not built", http.StatusServiceUnavailable)
		return
	}
	w.Header().Set("Cache-Control", "no-cache")
	h.serveFile(w, r, PageFile)
}

// serveFile sends a regular file of page. Invalid names, folders and
// missing files are 404; no listing, no redirect.
func (h *handler) serveFile(w http.ResponseWriter, r *http.Request, name string) {
	if h.page == nil || !fs.ValidPath(name) || strings.Contains(name, `\`) {
		http.NotFound(w, r)
		return
	}
	fi, err := fs.Stat(h.page, name)
	if err != nil || !fi.Mode().IsRegular() {
		http.NotFound(w, r)
		return
	}
	data, err := fs.ReadFile(h.page, name)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	http.ServeContent(w, r, fi.Name(), fi.ModTime(), bytes.NewReader(data))
}

func digits(s string) bool {
	if s == "" {
		return false
	}
	for _, c := range s {
		if c < '0' || c > '9' {
			return false
		}
	}
	return true
}

// soundID reports whether s looks like a sound ID: A-Z and _ only.
func soundID(s string) bool {
	if s == "" {
		return false
	}
	for _, c := range s {
		if (c < 'A' || c > 'Z') && c != '_' {
			return false
		}
	}
	return true
}
