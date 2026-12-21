// Package media serves loaded images by entry ID, and the user's sound
// files by sound ID, over HTTP.
//
// The app window gets it through the Wails AssetServer Handler; the OBS
// page (P4) can mount the same handler. Only IDs the lookup knows are
// served, so no request path ever reaches the file system.
package media

import (
	"bytes"
	"net/http"
	"os"
	"strconv"
)

// Prefix is the URL path of images: Prefix + entry ID.
const Prefix = "/img/"

// Lookup maps an entry ID to its file path.
type Lookup func(id int) (path string, ok bool)

// URL is the image URL of entry id.
func URL(id int) string { return Prefix + strconv.Itoa(id) }

// Handler serves GET Prefix{id}. Unknown IDs and other paths are 404.
// Images over content.MaxSide are sent scaled down, as Rulka shows them.
func Handler(lookup Lookup) http.Handler {
	return handler(lookup, newScaler(CacheBytes))
}

func handler(lookup Lookup, sc *scaler) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET "+Prefix+"{id}", func(w http.ResponseWriter, r *http.Request) {
		id, err := strconv.Atoi(r.PathValue("id"))
		if err != nil || id <= 0 {
			http.NotFound(w, r)
			return
		}
		path, ok := lookup(id)
		if !ok {
			http.NotFound(w, r)
			return
		}
		serveFile(w, r, path, sc)
	})
	return mux
}

// serveFile sends a regular file, capped by sc; the type comes from its
// extension.
func serveFile(w http.ResponseWriter, r *http.Request, path string, sc *scaler) {
	f, err := os.Open(path)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	defer f.Close()
	fi, err := f.Stat()
	if err != nil || !fi.Mode().IsRegular() {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("X-Content-Type-Options", "nosniff")
	if v, ok := sc.get(f, fi); ok {
		http.ServeContent(w, r, v.name, v.mod, bytes.NewReader(v.body))
		return
	}
	if _, err := f.Seek(0, 0); err != nil {
		http.NotFound(w, r)
		return
	}
	http.ServeContent(w, r, fi.Name(), fi.ModTime(), f)
}
