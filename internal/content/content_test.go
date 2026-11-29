package content

import (
	"path/filepath"
	"slices"
	"testing"

	"rulka_wails/internal/config"
)

func TestSupported(t *testing.T) {
	cases := map[string]bool{
		"a.png":                     true,
		"a.jpg":                     true,
		"A.PNG":                     true,
		"b.JpG":                     true,
		"dir/c.d.png":               true,
		"a.jpeg":                    false,
		"a.gif":                     false,
		"a.bmp":                     false,
		"a.webp":                    false,
		"png":                       false,
		"a.png.txt":                 false,
		"":                          false,
		"noext":                     false,
		filepath.Join("x", "y.jpg"): true,
	}
	for p, want := range cases {
		if got := Supported(p); got != want {
			t.Errorf("Supported(%q) = %v, want %v", p, got, want)
		}
	}
}

func TestName(t *testing.T) {
	cases := map[string]string{
		"cat.png":                        "cat",
		filepath.Join("a", "b", "x.jpg"): "x",
		"my.cat.PNG":                     "my.cat",
		"noext":                          "noext",
	}
	for p, want := range cases {
		if got := Name(p); got != want {
			t.Errorf("Name(%q) = %q, want %q", p, got, want)
		}
	}
}

func TestScaledSize(t *testing.T) {
	cases := []struct{ w, h, ww, wh int }{
		{100, 50, 100, 50},
		{1600, 1600, 1600, 1600},
		{1601, 1601, 1600, 1600},
		{3200, 1600, 1600, 800},
		{1600, 3201, 799, 1600},
		{4000, 3, 1600, 1},
		{3, 4000, 1, 1600},
		{1700, 100, 1600, 94},
	}
	for _, c := range cases {
		w, h := ScaledSize(c.w, c.h)
		if w != c.ww || h != c.wh {
			t.Errorf("ScaledSize(%d, %d) = %d, %d, want %d, %d", c.w, c.h, w, h, c.ww, c.wh)
		}
	}
}

func TestOrder(t *testing.T) {
	in := []string{"b.jpg", "z.png", "a.gif", "a.JPG", "c.PNG", "a.png"}
	want := []string{"z.png", "c.PNG", "a.png", "b.jpg", "a.JPG"}
	if got := Order(in); !slices.Equal(got, want) {
		t.Errorf("Order = %v, want %v", got, want)
	}
	if got := Order(nil); len(got) != 0 {
		t.Errorf("Order(nil) = %v", got)
	}
}

func TestStatePathIn(t *testing.T) {
	_, err := statePathIn(func() (string, error) { return "", errBoom })
	if err == nil {
		t.Fatal("want error")
	}
	p, err := statePathIn(func() (string, error) { return "base", nil })
	if err != nil || p != filepath.Join("base", AppDir, StateFile) {
		t.Errorf("statePathIn = %s, %v", p, err)
	}
}

func TestDefaultStatePath(t *testing.T) {
	p, err := DefaultStatePath()
	if err != nil {
		t.Skipf("no user config dir: %v", err)
	}
	if filepath.Base(p) != StateFile || filepath.Base(filepath.Dir(p)) != AppDir {
		t.Errorf("DefaultStatePath = %s", p)
	}
}

func TestLibraryRemoveAndClear(t *testing.T) {
	l := New("start")
	l.items = []Item{{Name: "a"}, {Name: "b"}, {Name: "c"}}
	it, err := l.Remove(1)
	if err != nil || it.Name != "b" {
		t.Fatalf("Remove(1) = %v, %v", it, err)
	}
	if names(l.Items()) != "a,c" {
		t.Errorf("after remove = %s", names(l.Items()))
	}
	for _, i := range []int{-1, 2} {
		if _, err := l.Remove(i); err == nil {
			t.Errorf("Remove(%d) want error", i)
		}
	}
	// Items is a copy.
	got := l.Items()
	got[0].Name = "x"
	if l.Items()[0].Name != "a" {
		t.Error("Items leaks the internal slice")
	}
	l.Clear()
	if l.Len() != 0 || l.LastFolder() != "start" {
		t.Errorf("after clear: len %d, last %q", l.Len(), l.LastFolder())
	}
	if l.State().LastFolder != "start" {
		t.Errorf("State = %+v", l.State())
	}
}

func TestAppDirMatchesConfig(t *testing.T) {
	if AppDir != config.AppDir {
		t.Errorf("AppDir = %q, config.AppDir = %q", AppDir, config.AppDir)
	}
}
