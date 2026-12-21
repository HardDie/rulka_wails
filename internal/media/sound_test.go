package media

import (
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

func TestSoundURL(t *testing.T) {
	if got := SoundURL("ARROW_SOUND_IMG", "/a b/t.mp3"); got != "/sound/ARROW_SOUND_IMG?v=%2Fa+b%2Ft.mp3" {
		t.Errorf("SoundURL = %q", got)
	}
}

func TestSoundHandler(t *testing.T) {
	dir := t.TempDir()
	write := func(name string) string {
		p := filepath.Join(dir, name)
		if err := os.WriteFile(p, []byte("bytes of "+name), 0o644); err != nil {
			t.Fatal(err)
		}
		return p
	}
	files := map[string]string{
		"MP3":    write("a.mp3"),
		"WAV":    write("b.WAV"),
		"OGG":    write("c.ogg"),
		"TXT":    write("d.txt"),
		"DIR":    dir,
		"GONE":   filepath.Join(dir, "gone.mp3"),
		"DIRMP3": filepath.Join(dir, "x.mp3"),
	}
	if err := os.Mkdir(files["DIRMP3"], 0o755); err != nil {
		t.Fatal(err)
	}
	h := SoundHandler(func(id string) (string, bool) {
		p, ok := files[id]
		return p, ok
	})
	tests := []struct {
		method, path string
		code         int
		ctype, body  string
	}{
		{"GET", "/sound/MP3?v=1", 200, "audio/mpeg", "bytes of a.mp3"},
		{"GET", "/sound/WAV", 200, "audio/wav", "bytes of b.WAV"},
		{"GET", "/sound/OGG", 200, "audio/ogg", "bytes of c.ogg"},
		{"HEAD", "/sound/MP3", 200, "audio/mpeg", ""},
		{"GET", "/sound/TXT", 404, "", ""},
		{"GET", "/sound/DIR", 404, "", ""},
		{"GET", "/sound/GONE", 404, "", ""},
		{"GET", "/sound/DIRMP3", 404, "", ""},
		{"GET", "/sound/NOPE", 404, "", ""},
		{"GET", "/sound/", 404, "", ""},
		{"POST", "/sound/MP3", 405, "", ""},
	}
	for _, tc := range tests {
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest(tc.method, tc.path, nil))
		if rec.Code != tc.code {
			t.Errorf("%s %s = %d, want %d", tc.method, tc.path, rec.Code, tc.code)
			continue
		}
		if tc.code != 200 {
			continue
		}
		if ct := rec.Header().Get("Content-Type"); ct != tc.ctype {
			t.Errorf("%s: type %q, want %q", tc.path, ct, tc.ctype)
		}
		if rec.Body.String() != tc.body {
			t.Errorf("%s: body %q", tc.path, rec.Body.String())
		}
		if rec.Header().Get("X-Content-Type-Options") != "nosniff" {
			t.Errorf("%s: no nosniff", tc.path)
		}
	}
}
