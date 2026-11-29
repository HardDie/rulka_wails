package media

import (
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

func TestURL(t *testing.T) {
	if got := URL(12); got != "/img/12" {
		t.Errorf("URL(12) = %q", got)
	}
}

func TestHandler(t *testing.T) {
	dir := t.TempDir()
	png := filepath.Join(dir, "cat.png")
	jpg := filepath.Join(dir, "dog.JPG")
	for _, p := range []string{png, jpg} {
		if err := os.WriteFile(p, []byte("bytes of "+filepath.Base(p)), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	files := map[int]string{1: png, 2: jpg, 3: dir, 4: filepath.Join(dir, "gone.png")}
	h := Handler(func(id int) (string, bool) {
		p, ok := files[id]
		return p, ok
	})

	tests := []struct {
		method, path string
		code         int
		ctype, body  string
	}{
		{"GET", "/img/1", 200, "image/png", "bytes of cat.png"},
		{"GET", "/img/2", 200, "image/jpeg", "bytes of dog.JPG"},
		{"HEAD", "/img/1", 200, "image/png", ""},
		{"GET", "/img/3", 404, "", ""},   // a folder
		{"GET", "/img/4", 404, "", ""},   // missing file
		{"GET", "/img/9", 404, "", ""},   // unknown ID
		{"GET", "/img/0", 404, "", ""},   // not an ID
		{"GET", "/img/-1", 404, "", ""},  // not an ID
		{"GET", "/img/abc", 404, "", ""}, // not an ID
		{"GET", "/img/..%2f..%2fetc%2fpasswd", 404, "", ""},
		{"GET", "/img/1/x", 404, "", ""},
		{"GET", "/other", 404, "", ""},
		{"POST", "/img/1", 405, "", ""},
	}
	for _, tc := range tests {
		t.Run(tc.method+" "+tc.path, func(t *testing.T) {
			rec := httptest.NewRecorder()
			h.ServeHTTP(rec, httptest.NewRequest(tc.method, tc.path, nil))
			if rec.Code != tc.code {
				t.Fatalf("code %d, want %d", rec.Code, tc.code)
			}
			if tc.code != 200 {
				return
			}
			if ct := rec.Header().Get("Content-Type"); ct != tc.ctype {
				t.Errorf("Content-Type %q, want %q", ct, tc.ctype)
			}
			if rec.Header().Get("X-Content-Type-Options") != "nosniff" {
				t.Error("nosniff missing")
			}
			if rec.Body.String() != tc.body {
				t.Errorf("body %q", rec.Body.String())
			}
		})
	}
}
