package overlay

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"testing/fstest"
)

// fakeImages answers 200 "img <path>" for any request it gets.
var fakeImages = http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
	io.WriteString(w, "img "+r.URL.Path)
})

func testPage() fstest.MapFS {
	return fstest.MapFS{
		"overlay.html":       {Data: []byte("<!doctype html><title>overlay</title>")},
		"index.html":         {Data: []byte("wails bridge")},
		"assets/app.js":      {Data: []byte("console.log(1)")},
		"assets/app.css":     {Data: []byte("body{}")},
		"assets/sub/a.png":   {Data: []byte("png")},
		"secret.txt":         {Data: []byte("secret")},
		"assets/dir/x/y.txt": {Data: []byte("y")},
	}
}

func do(h http.Handler, method, target, host string) *httptest.ResponseRecorder {
	r := httptest.NewRequest(method, target, nil)
	r.Host = "127.0.0.1:4747"
	if host != "" {
		r.Host = host
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, r)
	return rec
}

// fakeSounds answers 200 "sound <path>" for any request it gets.
var fakeSounds = http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
	io.WriteString(w, "sound "+r.URL.Path)
})

func TestHandlerSounds(t *testing.T) {
	h := Handler(fakeImages, fakeSounds, testPage(), nil)
	for _, c := range []struct {
		path string
		code int
	}{
		{"/sound/ARROW_SOUND_IMG", 200},
		{"/sound/ARROW_SOUND_IMG?v=x", 200},
		{"/sound/", 404},
		{"/sound/arrow", 404},
		{"/sound/A/B", 404},
		{"/sound/..", 404},
	} {
		rec := do(h, "GET", c.path, "")
		if rec.Code != c.code {
			t.Errorf("%s: code %d, want %d", c.path, rec.Code, c.code)
		}
		if c.code == 200 && rec.Body.String() != "sound /sound/ARROW_SOUND_IMG" {
			t.Errorf("%s: body %q", c.path, rec.Body.String())
		}
	}
	if rec := do(Handler(fakeImages, nil, testPage(), nil), "GET", "/sound/ARROW_SOUND_IMG", ""); rec.Code != 404 {
		t.Errorf("no sounds handler: %d", rec.Code)
	}
}

func TestHandlerRoutes(t *testing.T) {
	h := Handler(fakeImages, nil, testPage(), nil)
	for _, c := range []struct {
		method, path string
		code         int
		body, ctype  string
	}{
		{"GET", "/", 200, "<title>overlay</title>", "text/html"},
		{"HEAD", "/", 200, "", "text/html"},
		{"GET", "/assets/app.js", 200, "console.log(1)", "javascript"},
		{"GET", "/assets/app.css", 200, "body{}", "text/css"},
		{"GET", "/assets/sub/a.png", 200, "png", "image/png"},
		{"GET", "/img/7", 200, "img /img/7", ""},
		{"HEAD", "/img/7", 200, "img /img/7", ""},
		{"GET", "/index.html", 404, "", ""},
		{"GET", "/overlay.html", 404, "", ""},
		{"GET", "/secret.txt", 404, "", ""},
		{"GET", "/events", 404, "", ""},
		{"GET", "/assets/", 404, "", ""},
		{"GET", "/assets/sub", 404, "", ""},
		{"GET", "/assets/sub/", 404, "", ""},
		{"GET", "/assets/missing.js", 404, "", ""},
		{"GET", "/img/", 404, "", ""},
		{"GET", "/img/abc", 404, "", ""},
		{"GET", "/img/1/2", 404, "", ""},
		{"GET", "/img/-1", 404, "", ""},
	} {
		rec := do(h, c.method, c.path, "")
		if rec.Code != c.code {
			t.Errorf("%s %s: code %d, want %d", c.method, c.path, rec.Code, c.code)
			continue
		}
		if c.body != "" && !strings.Contains(rec.Body.String(), c.body) {
			t.Errorf("%s %s: body %q", c.method, c.path, rec.Body.String())
		}
		if c.ctype != "" && !strings.Contains(rec.Header().Get("Content-Type"), c.ctype) {
			t.Errorf("%s %s: type %q", c.method, c.path, rec.Header().Get("Content-Type"))
		}
		if c.method == "HEAD" && c.path == "/" && rec.Body.Len() != 0 {
			t.Errorf("HEAD / has a body")
		}
	}
}

func TestHandlerPageHeaders(t *testing.T) {
	rec := do(Handler(fakeImages, nil, testPage(), nil), "GET", "/", "")
	if rec.Header().Get("Cache-Control") != "no-cache" || rec.Header().Get("X-Content-Type-Options") != "nosniff" {
		t.Errorf("headers %v", rec.Header())
	}
	if rec.Header().Get("Access-Control-Allow-Origin") != "" {
		t.Error("CORS header set")
	}
}

func TestHandlerNoPage(t *testing.T) {
	h := Handler(fakeImages, nil, nil, nil)
	if rec := do(h, "GET", "/", ""); rec.Code != http.StatusServiceUnavailable {
		t.Errorf("/ without build: %d", rec.Code)
	}
	if rec := do(h, "GET", "/assets/app.js", ""); rec.Code != http.StatusNotFound {
		t.Errorf("asset without build: %d", rec.Code)
	}
	h = Handler(fakeImages, nil, fstest.MapFS{"index.html": {Data: []byte("x")}}, nil)
	if rec := do(h, "GET", "/", ""); rec.Code != http.StatusServiceUnavailable {
		t.Errorf("/ without overlay.html: %d", rec.Code)
	}
}

func TestHandlerMethods(t *testing.T) {
	h := Handler(fakeImages, nil, testPage(), nil)
	for _, m := range []string{"POST", "PUT", "DELETE", "PATCH", "OPTIONS"} {
		for _, p := range []string{"/", "/img/1", "/assets/app.js", "/nothing"} {
			rec := do(h, m, p, "")
			if rec.Code != http.StatusMethodNotAllowed || rec.Header().Get("Allow") != "GET, HEAD" {
				t.Errorf("%s %s: %d, Allow %q", m, p, rec.Code, rec.Header().Get("Allow"))
			}
		}
	}
}

func TestHandlerTraversal(t *testing.T) {
	h := Handler(fakeImages, nil, testPage(), nil)
	for _, p := range []string{
		"/assets/../secret.txt",
		"/assets/../../etc/passwd",
		"/assets/%2e%2e/secret.txt",
		"/assets/sub/../../secret.txt",
		"/assets/..%2fsecret.txt",
		"/assets/..%5csecret.txt",
		"/assets//app.js",
		"/assets/./app.js",
		"/img/../secret.txt",
		"/img/%2e%2e/secret.txt",
		"/../secret.txt",
	} {
		if rec := do(h, "GET", p, ""); rec.Code != http.StatusNotFound {
			t.Errorf("%s: %d %q", p, rec.Code, rec.Body.String())
		}
	}
}

func TestHandlerHost(t *testing.T) {
	h := Handler(fakeImages, nil, testPage(), nil)
	for host, code := range map[string]int{
		"127.0.0.1:4747":     200,
		"127.0.0.1":          200,
		"localhost:4747":     200,
		"LocalHost":          200,
		"192.168.1.5:4747":   200,
		"[::1]:4747":         200,
		"[::1]":              200,
		"evil.example:4747":  403,
		"evil.example":       403,
		"localhost.evil.com": 403,
		"":                   403,
	} {
		r := httptest.NewRequest("GET", "/", nil)
		r.Host = host
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, r)
		if rec.Code != code {
			t.Errorf("Host %q: %d, want %d", host, rec.Code, code)
		}
	}
	// 403 wins over 405.
	if rec := do(h, "POST", "/", "evil.example"); rec.Code != http.StatusForbidden {
		t.Errorf("POST from bad host: %d", rec.Code)
	}
}
