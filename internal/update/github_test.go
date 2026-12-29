package update

import (
	"bytes"
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"
	"time"
)

func TestLatest(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/repos/HardDie/rulka_wails/releases/latest" {
			http.NotFound(w, r)
			return
		}
		if r.Header.Get("User-Agent") != UserAgent || r.Header.Get("Accept") != "application/vnd.github+json" {
			t.Errorf("headers %v", r.Header)
		}
		if r.Header.Get("Authorization") != "" || r.Header.Get("Cookie") != "" {
			t.Error("credentials sent")
		}
		w.Write([]byte(`{"tag_name":"v0.2.0","html_url":"https://x/r","assets":[{"name":"SHA256SUMS","browser_download_url":"https://x/s","size":3}]}`))
	}))
	defer srv.Close()
	c := &Client{API: srv.URL + "/"}
	rel, err := c.Latest(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if rel.Tag != "v0.2.0" || rel.URL != "https://x/r" || len(rel.Assets) != 1 || rel.Assets[0].Size != 3 {
		t.Errorf("rel = %+v", rel)
	}
	c.Repo = "other/repo"
	if _, err := c.Latest(context.Background()); err == nil || !strings.Contains(err.Error(), "404") {
		t.Errorf("404: err = %v", err)
	}
}

func TestLatestWeb(t *testing.T) {
	to := "/new/name/releases/tag/v0.3.0"
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodHead {
			t.Errorf("method %s", r.Method)
		}
		switch r.URL.Path {
		case "/HardDie/rulka_wails/releases/latest":
			http.Redirect(w, r, to, http.StatusFound)
		case "/gone":
			http.NotFound(w, r)
		}
	}))
	defer srv.Close()
	c := &Client{Web: srv.URL + "/"}
	rel, err := c.LatestWeb(context.Background())
	if err != nil || rel.Tag != "v0.3.0" || rel.URL != srv.URL+to {
		t.Fatalf("rel = %+v, %v", rel, err)
	}
	want := Asset{Name: "a.zip", URL: srv.URL + "/new/name/releases/download/v0.3.0/a.zip"}
	if a := rel.WebAsset("a.zip"); a != want {
		t.Errorf("asset = %+v", a)
	}
	// No release yet (GitHub goes to the list), an empty tag, a 404.
	for _, to = range []string{"/HardDie/rulka_wails/releases", "/x/releases/tag/", "/gone"} {
		if _, err := c.LatestWeb(context.Background()); err == nil {
			t.Errorf("%s accepted", to)
		}
	}
}

func TestLatestBadJSON(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Write([]byte(`{"tag_name":`))
	}))
	defer srv.Close()
	if _, err := (&Client{API: srv.URL}).Latest(context.Background()); err == nil {
		t.Error("bad JSON accepted")
	}
}

func TestLatestTimeout(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		<-r.Context().Done()
	}))
	defer srv.Close()
	c := &Client{API: srv.URL, Timeout: 50 * time.Millisecond}
	if _, err := c.Latest(context.Background()); !errors.Is(err, context.DeadlineExceeded) {
		t.Errorf("err = %v", err)
	}
	if _, err := (&Client{}).get(context.Background(), "::bad", ""); err == nil {
		t.Error("bad URL accepted")
	}
	if _, err := (&Client{}).Fetch(context.Background(), "http://127.0.0.1:1/x", 10); err == nil {
		t.Error("closed port accepted")
	}
}

func TestFetch(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Write([]byte("0123456789"))
	}))
	defer srv.Close()
	c := &Client{HTTP: srv.Client()}
	if b, err := c.Fetch(context.Background(), srv.URL, 10); err != nil || string(b) != "0123456789" {
		t.Errorf("Fetch = %q, %v", b, err)
	}
	if _, err := c.Fetch(context.Background(), srv.URL, 9); !errors.Is(err, ErrTooLarge) {
		t.Errorf("limit: err = %v", err)
	}
}

// body serves n bytes in chunks, flushing each; with length it sets
// Content-Length, else the response is chunked.
func body(n int, length bool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if length {
			w.Header().Set("Content-Length", strconv.Itoa(n))
		}
		for i := 0; i < n; i += 100 {
			k := min(100, n-i)
			w.Write(bytes.Repeat([]byte{'x'}, k))
			w.(http.Flusher).Flush()
		}
	}
}

func TestDownloadProgress(t *testing.T) {
	for _, length := range []bool{true, false} {
		srv := httptest.NewServer(body(1000, length))
		var got bytes.Buffer
		var calls [][2]int64
		n, err := (&Client{}).Download(context.Background(), srv.URL, &got, 1000, func(d, tot int64) {
			calls = append(calls, [2]int64{d, tot})
		})
		srv.Close()
		if err != nil || n != 1000 || got.Len() != 1000 {
			t.Fatalf("length %v: n %d, err %v", length, n, err)
		}
		total := int64(-1)
		if length {
			total = 1000
		}
		if calls[0] != [2]int64{0, total} || calls[len(calls)-1] != [2]int64{1000, total} {
			t.Errorf("length %v: progress %v", length, calls)
		}
	}
}

func TestDownloadLimits(t *testing.T) {
	for _, length := range []bool{true, false} {
		srv := httptest.NewServer(body(1000, length))
		_, err := (&Client{}).Download(context.Background(), srv.URL, &bytes.Buffer{}, 999, nil)
		srv.Close()
		if !errors.Is(err, ErrTooLarge) {
			t.Errorf("length %v: err = %v", length, err)
		}
	}
	srv := httptest.NewServer(http.NotFoundHandler())
	defer srv.Close()
	if _, err := (&Client{}).Download(context.Background(), srv.URL, &bytes.Buffer{}, 10, nil); err == nil {
		t.Error("404 accepted")
	}
}

type failWriter struct{}

func (failWriter) Write([]byte) (int, error) { return 0, errors.New("disk full") }

func TestDownloadWriteError(t *testing.T) {
	srv := httptest.NewServer(body(10, true))
	defer srv.Close()
	if _, err := (&Client{}).Download(context.Background(), srv.URL, failWriter{}, 100, nil); err == nil || err.Error() != "disk full" {
		t.Errorf("err = %v", err)
	}
}

func TestDownloadShort(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Length", "100")
		w.Write([]byte("short"))
		// Hijack and close so the client sees the body end early.
		c, _, _ := w.(http.Hijacker).Hijack()
		c.Close()
	}))
	defer srv.Close()
	if _, err := (&Client{}).Download(context.Background(), srv.URL, &bytes.Buffer{}, 1000, nil); err == nil {
		t.Error("short body accepted")
	}
}

// hang sends a few bytes, then nothing until the client goes away.
func hang(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Length", "100")
	w.Write([]byte("abc"))
	w.(http.Flusher).Flush()
	<-r.Context().Done()
}

func TestDownloadStall(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(hang))
	defer srv.Close()
	c := &Client{Stall: 100 * time.Millisecond}
	if _, err := c.Download(context.Background(), srv.URL, &bytes.Buffer{}, 1000, nil); !errors.Is(err, ErrStalled) {
		t.Errorf("err = %v", err)
	}
}

func TestDownloadCancel(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(hang))
	defer srv.Close()
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan error)
	go func() {
		_, err := (&Client{}).Download(ctx, srv.URL, &bytes.Buffer{}, 1000, func(d, _ int64) {
			if d > 0 {
				cancel()
			}
		})
		done <- err
	}()
	select {
	case err := <-done:
		if !errors.Is(err, context.Canceled) {
			t.Errorf("err = %v", err)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("cancel did not stop the download")
	}
}
