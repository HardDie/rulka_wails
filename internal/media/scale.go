package media

import (
	"bytes"
	"container/list"
	"image"
	"image/jpeg"
	"image/png"
	"os"
	"sync"
	"time"

	"golang.org/x/image/draw"

	"rulka_wails/internal/content"
)

// CacheBytes bounds the memory held by scaled images.
const CacheBytes = 256 << 20

// scaled is one image after Rulka's MaxSide cap, encoded for the webview.
type scaled struct {
	key  cacheKey
	body []byte
	mod  time.Time
	// name carries the extension that sets Content-Type.
	name string
}

// cacheKey changes when the file changes.
type cacheKey struct {
	path string
	size int64
	mod  time.Time
}

// scaler caps images at content.MaxSide, like SpriteLoader.TextureToTexture2D.
// A full-size photo made WebKit decode tens of megapixels on the main
// thread when its cell scrolled in, which stalled the spin.
// Results are kept in a byte-bounded LRU.
type scaler struct {
	mu    sync.Mutex
	limit int
	used  int
	order *list.List // front = most recent; values are *scaled
	items map[cacheKey]*list.Element
}

func newScaler(limit int) *scaler {
	return &scaler{limit: limit, order: list.New(), items: map[cacheKey]*list.Element{}}
}

// get returns the capped image of f, or ok=false when f needs no cap
// (or cannot be decoded): the caller then sends the file as it is.
func (s *scaler) get(f *os.File, fi os.FileInfo) (*scaled, bool) {
	key := cacheKey{f.Name(), fi.Size(), fi.ModTime()}
	if v := s.lookup(key); v != nil {
		return v, true
	}
	cfg, _, err := image.DecodeConfig(f)
	if err != nil {
		return nil, false
	}
	w, h := content.ScaledSize(cfg.Width, cfg.Height)
	if w == cfg.Width && h == cfg.Height {
		return nil, false
	}
	if _, err := f.Seek(0, 0); err != nil {
		return nil, false
	}
	src, format, err := image.Decode(f)
	if err != nil {
		return nil, false
	}
	v, err := encode(resize(src, w, h), format)
	if err != nil {
		return nil, false
	}
	v.key, v.mod = key, fi.ModTime()
	s.store(v)
	return v, true
}

// resize draws src into w×h with Catmull-Rom (smooth downscale).
func resize(src image.Image, w, h int) image.Image {
	dst := image.NewNRGBA(image.Rect(0, 0, w, h))
	draw.CatmullRom.Scale(dst, dst.Bounds(), src, src.Bounds(), draw.Src, nil)
	return dst
}

// encode keeps JPEG as JPEG and everything else as PNG (alpha survives).
func encode(img image.Image, format string) (*scaled, error) {
	var b bytes.Buffer
	if format == "jpeg" {
		if err := jpeg.Encode(&b, img, &jpeg.Options{Quality: 92}); err != nil {
			return nil, err
		}
		return &scaled{body: b.Bytes(), name: "image.jpg"}, nil
	}
	enc := png.Encoder{CompressionLevel: png.BestSpeed}
	if err := enc.Encode(&b, img); err != nil {
		return nil, err
	}
	return &scaled{body: b.Bytes(), name: "image.png"}, nil
}

func (s *scaler) lookup(k cacheKey) *scaled {
	s.mu.Lock()
	defer s.mu.Unlock()
	e, ok := s.items[k]
	if !ok {
		return nil
	}
	s.order.MoveToFront(e)
	return e.Value.(*scaled)
}

func (s *scaler) store(v *scaled) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, ok := s.items[v.key]; ok || len(v.body) > s.limit {
		return
	}
	s.items[v.key] = s.order.PushFront(v)
	s.used += len(v.body)
	for s.used > s.limit {
		last := s.order.Back()
		old := last.Value.(*scaled)
		s.order.Remove(last)
		delete(s.items, old.key)
		s.used -= len(old.body)
	}
}
