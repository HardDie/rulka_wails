package bindings

import (
	"path/filepath"
	"testing"

	"rulka_wails/internal/global"
)

func TestGlobalLanguage(t *testing.T) {
	p := filepath.Join(t.TempDir(), global.FileName)
	s, err := global.Open(p)
	if err != nil {
		t.Fatal(err)
	}
	g := NewGlobal(s)
	if g.Language() != "ru" {
		t.Errorf("default = %q", g.Language())
	}
	if err := g.SetLanguage("en"); err != nil || g.Language() != "en" {
		t.Fatalf("SetLanguage(en) = %v, now %q", err, g.Language())
	}
	if err := g.SetLanguage("xx"); err == nil || g.Language() != "en" {
		t.Errorf("SetLanguage(xx) = %v, now %q", err, g.Language())
	}
	c, err := global.Load(p)
	if err != nil || c.CurrentLanguage != global.EN {
		t.Errorf("saved %+v, %v", c, err)
	}
}
