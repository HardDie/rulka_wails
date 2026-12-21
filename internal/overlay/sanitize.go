package overlay

import (
	"crypto/sha256"
	"encoding/hex"

	"rulka_wails/internal/config"
	"rulka_wails/internal/roulette"
)

// PageItem is an image entry as the page sees it: no file path.
type PageItem struct {
	ID     int    `json:"id"`
	Name   string `json:"name"`
	Width  int    `json:"width"`
	Height int    `json:"height"`
}

// PageStrip is roulette.Strip with path-free retained entries.
type PageStrip struct {
	roulette.Strip
	Retained []PageItem `json:"retained"`
}

// PageState is the streamed state (ADR 015 §8.5).
//
// It is roulette.State with the keys at, lastFolder and every
// items[].path / strip.retained[].path left out. Each
// config.customSounds[].filePath is a hash of the path instead
// (FileKey): the page only needs to know that the file changed (ADR 022). The outer fields
// shadow the embedded ones of the same JSON name; a nil pointer with
// omitempty drops the key. The stream stamps at itself at write time
// (ADR 015 §12.1).
type PageState struct {
	roulette.State
	At         *struct{}     `json:"at,omitempty"`
	LastFolder *struct{}     `json:"lastFolder,omitempty"`
	Items      []PageItem    `json:"items"`
	Strip      PageStrip     `json:"strip"`
	Config     config.Config `json:"config"`
}

// Sanitize drops file paths, lastFolder and at from st.
// st is not changed.
func Sanitize(st roulette.State) PageState {
	return PageState{
		State:  st,
		Items:  pageItems(st.Items),
		Strip:  PageStrip{Strip: st.Strip, Retained: pageItems(st.Strip.Retained)},
		Config: pageConfig(st.Config),
	}
}

// FileKey stands for a file path on the page: "" stays "", any other
// path is a short hash of it.
func FileKey(path string) string {
	if path == "" {
		return ""
	}
	h := sha256.Sum256([]byte(path))
	return hex.EncodeToString(h[:8])
}

func pageConfig(c config.Config) config.Config {
	c = c.Clone()
	for i := range c.CustomSounds {
		c.CustomSounds[i].FilePath = FileKey(c.CustomSounds[i].FilePath)
	}
	for i := range c.CustomSprites {
		c.CustomSprites[i].FilePath = FileKey(c.CustomSprites[i].FilePath)
		c.CustomSprites[i].TextParameters.FontPath = FileKey(c.CustomSprites[i].TextParameters.FontPath)
	}
	return c
}

func pageItems(es []roulette.Entry) []PageItem {
	out := make([]PageItem, len(es))
	for i, e := range es {
		out[i] = PageItem{ID: e.ID, Name: e.Name, Width: e.Width, Height: e.Height}
	}
	return out
}
