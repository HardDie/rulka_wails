package media

import (
	"bytes"
	"image"
	"image/color"
	"image/jpeg"
	"image/png"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"time"

	"rulka_wails/internal/content"
)

func writeImage(t *testing.T, path string, w, h int, alpha uint8) {
	t.Helper()
	img := image.NewNRGBA(image.Rect(0, 0, w, h))
	for y := 0; y < h; y++ {
		for x := 0; x < w; x++ {
			img.SetNRGBA(x, y, color.NRGBA{uint8(x), uint8(y), 90, alpha})
		}
	}
	var b bytes.Buffer
	var err error
	if filepath.Ext(path) == ".jpg" {
		err = jpeg.Encode(&b, img, nil)
	} else {
		err = png.Encode(&b, img)
	}
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, b.Bytes(), 0o644); err != nil {
		t.Fatal(err)
	}
}

func fetch(t *testing.T, sc *scaler, path string) (*httptest.ResponseRecorder, image.Image, string) {
	t.Helper()
	h := handler(func(int) (string, bool) { return path, true }, sc)
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest("GET", "/img/1", nil))
	if rec.Code != 200 {
		t.Fatalf("code %d", rec.Code)
	}
	img, format, err := image.Decode(bytes.NewReader(rec.Body.Bytes()))
	if err != nil {
		return rec, nil, ""
	}
	return rec, img, format
}

func TestScaleCapsLargeImages(t *testing.T) {
	dir := t.TempDir()
	tests := []struct {
		name       string
		w, h       int
		ctype, fmt string
		alpha      uint8
		long       int // the capped long side
	}{
		{"wide.png", 3200, 800, "image/png", "png", 128, 1600},
		{"tall.jpg", 1000, 2400, "image/jpeg", "jpeg", 255, 1600},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			p := filepath.Join(dir, tc.name)
			writeImage(t, p, tc.w, tc.h, tc.alpha)
			rec, img, format := fetch(t, newScaler(CacheBytes), p)
			if ct := rec.Header().Get("Content-Type"); ct != tc.ctype {
				t.Errorf("Content-Type %q, want %q", ct, tc.ctype)
			}
			if format != tc.fmt {
				t.Fatalf("format %q, want %q", format, tc.fmt)
			}
			wantW, wantH := content.ScaledSize(tc.w, tc.h)
			if b := img.Bounds(); b.Dx() != wantW || b.Dy() != wantH {
				t.Errorf("size %v, want %dx%d", b.Size(), wantW, wantH)
			}
			if max(wantW, wantH) != tc.long {
				t.Errorf("long side %d, want %d", max(wantW, wantH), tc.long)
			}
			if tc.alpha < 255 {
				if _, _, _, a := img.At(10, 10).RGBA(); a>>8 < 120 || a>>8 > 136 {
					t.Errorf("alpha %d, want about %d", a>>8, tc.alpha)
				}
			}
		})
	}
}

func TestScaleKeepsSmallImagesAsTheyAre(t *testing.T) {
	p := filepath.Join(t.TempDir(), "small.png")
	writeImage(t, p, content.MaxSide, 300, 255)
	raw, _ := os.ReadFile(p)
	rec, _, _ := fetch(t, newScaler(CacheBytes), p)
	if !bytes.Equal(rec.Body.Bytes(), raw) {
		t.Error("an image within the cap is not sent as stored")
	}
}

func TestScaleFallsBackToTheFileOnBrokenData(t *testing.T) {
	p := filepath.Join(t.TempDir(), "broken.png")
	var b bytes.Buffer
	if err := png.Encode(&b, image.NewGray(image.Rect(0, 0, 2000, 10))); err != nil {
		t.Fatal(err)
	}
	cut := b.Bytes()[:60] // valid header (2000 wide), data cut off
	if err := os.WriteFile(p, cut, 0o644); err != nil {
		t.Fatal(err)
	}
	rec, _, _ := fetch(t, newScaler(CacheBytes), p)
	if !bytes.Equal(rec.Body.Bytes(), cut) {
		t.Error("a broken image is not sent as stored")
	}
}

func TestScaleCacheReusesAndRefreshes(t *testing.T) {
	p := filepath.Join(t.TempDir(), "a.png")
	writeImage(t, p, 2000, 100, 255)
	sc := newScaler(CacheBytes)
	first, _, _ := fetch(t, sc, p)
	if sc.order.Len() != 1 {
		t.Fatalf("cache has %d entries", sc.order.Len())
	}
	again, _, _ := fetch(t, sc, p)
	if !bytes.Equal(first.Body.Bytes(), again.Body.Bytes()) || sc.order.Len() != 1 {
		t.Error("second request not served from the cache")
	}
	// A changed file gets a new entry.
	writeImage(t, p, 3000, 100, 255)
	later := time.Now().Add(time.Minute)
	if err := os.Chtimes(p, later, later); err != nil {
		t.Fatal(err)
	}
	_, img, _ := fetch(t, sc, p)
	if img.Bounds().Dx() != 1600 || img.Bounds().Dy() != 53 {
		t.Errorf("stale image served: %v", img.Bounds().Size())
	}
}

func TestScaleCacheEvictsByBytes(t *testing.T) {
	dir := t.TempDir()
	paths := []string{filepath.Join(dir, "a.png"), filepath.Join(dir, "b.png"), filepath.Join(dir, "c.png")}
	for _, p := range paths {
		writeImage(t, p, 2000, 200, 255)
	}
	probe := newScaler(CacheBytes)
	fetch(t, probe, paths[0])
	one := probe.used
	sc := newScaler(2*one + one/2) // room for two
	for _, p := range paths {
		fetch(t, sc, p)
	}
	if sc.order.Len() != 2 || sc.used > sc.limit {
		t.Fatalf("entries %d, used %d of %d", sc.order.Len(), sc.used, sc.limit)
	}
	if sc.lookup(cacheKeyOf(t, paths[0])) != nil {
		t.Error("oldest entry kept")
	}
	// An entry larger than the whole cache is not kept.
	tiny := newScaler(10)
	fetch(t, tiny, paths[0])
	if tiny.order.Len() != 0 {
		t.Error("oversized entry stored")
	}
}

func cacheKeyOf(t *testing.T, p string) cacheKey {
	t.Helper()
	fi, err := os.Stat(p)
	if err != nil {
		t.Fatal(err)
	}
	return cacheKey{p, fi.Size(), fi.ModTime()}
}
