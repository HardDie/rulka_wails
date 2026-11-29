// Package media serves loaded images by entry ID over HTTP.
//
// The app window gets it through the Wails AssetServer Handler; the OBS
// page (P4) can mount the same handler. Only IDs the lookup knows are
// served, so no request path ever reaches the file system.
package media

import (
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
func Handler(lookup Lookup) http.Handler {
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
		serveFile(w, r, path)
	})
	return mux
}

// serveFile sends a regular file; the type comes from its extension.
func serveFile(w http.ResponseWriter, r *http.Request, path string) {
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
	http.ServeContent(w, r, fi.Name(), fi.ModTime(), f)
}
