// Package content is the Image Roulette image list.
//
// It follows Rulka's AssetsLoader, SpriteLoader and ContentViewer.
// See docs/wiki/Mechanics.md §4 and §7.
// A Library is not safe for concurrent use; the roulette service owns it.
package content

import (
	"errors"
	"fmt"
	"image"
	_ "image/jpeg" // Register the JPEG decoder.
	_ "image/png"  // Register the PNG decoder.
	"io/fs"
	"os"
	"path/filepath"
	"strings"
)

// MaxSide is the longest side Rulka keeps; larger images are scaled down.
const MaxSide = 1600

// Extensions are the loaded file types, in scan order.
var Extensions = []string{".png", ".jpg"}

// ErrIndex reports an item index out of range.
var ErrIndex = errors.New("content: index out of range")

// Item is one loaded image.
type Item struct {
	// Name is the file name without extension, as Rulka shows it.
	Name string `json:"name"`
	// Path is the absolute file path.
	Path string `json:"path"`
	// Width and Height are the size after the MaxSide cap.
	Width  int `json:"width"`
	Height int `json:"height"`
}

// Supported reports whether path has a loaded extension.
// The match ignores case, as Windows does in Rulka.
func Supported(path string) bool {
	return extRank(path) >= 0
}

func extRank(path string) int {
	ext := strings.ToLower(filepath.Ext(path))
	for i, e := range Extensions {
		if ext == e {
			return i
		}
	}
	return -1
}

// Name returns the file name without its extension.
func Name(path string) string {
	base := filepath.Base(path)
	return strings.TrimSuffix(base, filepath.Ext(base))
}

// ScaledSize applies Rulka's MaxSide cap (SpriteLoader.TextureToTexture2D).
// The long side becomes MaxSide; the short side is floored.
func ScaledSize(w, h int) (int, int) {
	if w <= MaxSide && h <= MaxSide {
		return w, h
	}
	scale := float32(MaxSide) / float32(max(w, h))
	if w <= h {
		return int(float32(w) * scale), MaxSide
	}
	return MaxSide, int(float32(h) * scale)
}

// Order sorts paths like Rulka's folder scan.
// All PNG files come first, then all JPG files.
// Unsupported paths are dropped.
// Inside a group the input order is kept.
func Order(paths []string) []string {
	out := make([]string, 0, len(paths))
	for rank := range Extensions {
		for _, p := range paths {
			if extRank(p) == rank {
				out = append(out, p)
			}
		}
	}
	return out
}

// Scan lists the supported files under dir, in all subfolders.
// The walk is lexical, so the order is the same on every OS.
func Scan(dir string) ([]string, error) {
	var paths []string
	err := filepath.WalkDir(dir, func(p string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if d.Type().IsRegular() && Supported(p) {
			paths = append(paths, p)
		}
		return nil
	})
	if err != nil {
		return nil, fmt.Errorf("scan %s: %w", dir, err)
	}
	return Order(paths), nil
}

// Probe reads the image header of path and returns its item.
// The format is sniffed from the bytes, not the extension.
func Probe(path string) (Item, error) {
	abs, err := filepath.Abs(path)
	if err != nil {
		return Item{}, err
	}
	f, err := os.Open(abs)
	if err != nil {
		return Item{}, err
	}
	defer f.Close()
	cfg, _, err := image.DecodeConfig(f)
	if err != nil {
		return Item{}, fmt.Errorf("decode %s: %w", abs, err)
	}
	w, h := ScaledSize(cfg.Width, cfg.Height)
	return Item{Name: Name(abs), Path: abs, Width: w, Height: h}, nil
}
