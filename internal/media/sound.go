package media

import (
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
)

// SoundPrefix is the URL path of the user's sound files: SoundPrefix + sound ID.
// The query is only a cache key; the lookup decides the file (ADR 022).
const SoundPrefix = "/sound/"

// SoundLookup maps a sound ID to the file the config names for it.
type SoundLookup func(id string) (path string, ok bool)

// SoundURL is the URL of sound id; key changes when its file does.
func SoundURL(id, key string) string {
	return SoundPrefix + id + "?v=" + url.QueryEscape(key)
}

// soundTypes are the Content-Types of config.SoundExtensions. Go's own
// table has none of them, and OS tables differ.
var soundTypes = map[string]string{
	".mp3": "audio/mpeg",
	".wav": "audio/wav",
	".ogg": "audio/ogg",
}

// SoundHandler serves GET SoundPrefix{id}. Unknown IDs, other file types
// and missing files are 404, so no request path reaches the file system.
func SoundHandler(lookup SoundLookup) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET "+SoundPrefix+"{id}", func(w http.ResponseWriter, r *http.Request) {
		path, ok := lookup(r.PathValue("id"))
		ctype := soundTypes[strings.ToLower(filepath.Ext(path))]
		if !ok || ctype == "" {
			http.NotFound(w, r)
			return
		}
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
		w.Header().Set("Content-Type", ctype)
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Cache-Control", "no-cache")
		http.ServeContent(w, r, fi.Name(), fi.ModTime(), f)
	})
	return mux
}
