package content

import (
	"errors"
	"image"
	"image/color"
	"image/jpeg"
	"image/png"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

var errBoom = errors.New("boom")

func names(items []Item) string {
	out := make([]string, len(items))
	for i, it := range items {
		out[i] = it.Name
	}
	return strings.Join(out, ",")
}

func writeImage(t *testing.T, path string, w, h int, asJPEG bool) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatal(err)
	}
	img := image.NewRGBA(image.Rect(0, 0, w, h))
	img.Set(0, 0, color.RGBA{R: 255, A: 255})
	f, err := os.Create(path)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	if asJPEG {
		err = jpeg.Encode(f, img, nil)
	} else {
		err = png.Encode(f, img)
	}
	if err != nil {
		t.Fatal(err)
	}
}

func writeFile(t *testing.T, path, data string) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte(data), 0o644); err != nil {
		t.Fatal(err)
	}
}

// fixture builds a folder like a user's image folder.
func fixture(t *testing.T) string {
	dir := t.TempDir()
	writeImage(t, filepath.Join(dir, "b.jpg"), 4, 3, true)
	writeImage(t, filepath.Join(dir, "a.png"), 2, 2, false)
	writeImage(t, filepath.Join(dir, "C.PNG"), 3, 1, false)
	writeImage(t, filepath.Join(dir, "sub", "d.png"), 1, 5, false)
	writeImage(t, filepath.Join(dir, "sub", "deep", "e.JPG"), 2, 1, true)
	writeImage(t, filepath.Join(dir, "big.png"), 3200, 1000, false)
	// A PNG named .jpg loads: the format is sniffed.
	writeImage(t, filepath.Join(dir, "sniff.jpg"), 6, 6, false)
	// Not loaded: other extensions.
	writeImage(t, filepath.Join(dir, "f.jpeg"), 1, 1, true)
	writeFile(t, filepath.Join(dir, "g.gif"), "GIF89a")
	writeFile(t, filepath.Join(dir, "notes.txt"), "hi")
	// Skipped: fails to decode.
	writeFile(t, filepath.Join(dir, "broken.png"), "not an image")
	// A folder with an image extension is not a file.
	if err := os.Mkdir(filepath.Join(dir, "folder.png"), 0o755); err != nil {
		t.Fatal(err)
	}
	return dir
}

func TestScan(t *testing.T) {
	dir := fixture(t)
	paths, err := Scan(dir)
	if err != nil {
		t.Fatal(err)
	}
	var rel []string
	for _, p := range paths {
		r, _ := filepath.Rel(dir, p)
		rel = append(rel, filepath.ToSlash(r))
	}
	want := "C.PNG,a.png,big.png,broken.png,sub/d.png,b.jpg,sniff.jpg,sub/deep/e.JPG"
	if got := strings.Join(rel, ","); got != want {
		t.Errorf("Scan =\n %s\nwant\n %s", got, want)
	}
}

func TestScanMissing(t *testing.T) {
	if _, err := Scan(filepath.Join(t.TempDir(), "nope")); err == nil {
		t.Fatal("want error")
	}
}

func TestProbe(t *testing.T) {
	dir := fixture(t)
	it, err := Probe(filepath.Join(dir, "big.png"))
	if err != nil {
		t.Fatal(err)
	}
	if it.Name != "big" || it.Width != 1600 || it.Height != 500 || !filepath.IsAbs(it.Path) {
		t.Errorf("Probe = %+v", it)
	}
	if _, err := Probe(filepath.Join(dir, "broken.png")); err == nil {
		t.Error("broken: want error")
	}
	if _, err := Probe(filepath.Join(dir, "missing.png")); err == nil {
		t.Error("missing: want error")
	}
}

func TestLoadFolder(t *testing.T) {
	dir := fixture(t)
	l := New("")
	l.items = []Item{{Name: "old"}}
	skipped, err := l.LoadFolder(dir)
	if err != nil {
		t.Fatal(err)
	}
	if got := names(l.Items()); got != "C,a,big,d,b,sniff,e" {
		t.Errorf("items = %s", got)
	}
	if len(skipped) != 1 || !strings.Contains(skipped[0].Error(), "broken.png") {
		t.Errorf("skipped = %v", skipped)
	}
	if l.LastFolder() != dir {
		t.Errorf("last folder = %q, want %q", l.LastFolder(), dir)
	}
	b := l.Items()[4]
	if b.Width != 4 || b.Height != 3 || b.Path != filepath.Join(dir, "b.jpg") {
		t.Errorf("b = %+v", b)
	}

	// Remove renumbers the rest.
	if _, err := l.Remove(0); err != nil {
		t.Fatal(err)
	}
	if got := names(l.Items()); got != "a,big,d,b,sniff,e" {
		t.Errorf("after remove = %s", got)
	}
}

func TestLoadFolderRelative(t *testing.T) {
	dir := fixture(t)
	t.Chdir(dir)
	l := New("")
	if _, err := l.LoadFolder("sub"); err != nil {
		t.Fatal(err)
	}
	if l.LastFolder() != filepath.Join(dir, "sub") || names(l.Items()) != "d,e" {
		t.Errorf("last %q items %s", l.LastFolder(), names(l.Items()))
	}
}

func TestLoadFolderMissingClears(t *testing.T) {
	l := New("keep")
	l.items = []Item{{Name: "old"}}
	if _, err := l.LoadFolder(filepath.Join(t.TempDir(), "nope")); err == nil {
		t.Fatal("want error")
	}
	if l.Len() != 0 || l.LastFolder() != "keep" {
		t.Errorf("len %d, last %q", l.Len(), l.LastFolder())
	}
}

func TestLoadFolderEmpty(t *testing.T) {
	dir := t.TempDir()
	l := New("")
	skipped, err := l.LoadFolder(dir)
	if err != nil || skipped != nil || l.Len() != 0 || l.LastFolder() != dir {
		t.Errorf("skipped %v err %v len %d last %q", skipped, err, l.Len(), l.LastFolder())
	}
}

func TestLoadFile(t *testing.T) {
	dir := fixture(t)
	l := New("")
	l.items = []Item{{Name: "old"}, {Name: "old2"}}
	if err := l.LoadFile(filepath.Join(dir, "sub", "d.png")); err != nil {
		t.Fatal(err)
	}
	if names(l.Items()) != "d" || l.LastFolder() != filepath.Join(dir, "sub") {
		t.Errorf("items %s last %q", names(l.Items()), l.LastFolder())
	}

	for _, bad := range []string{"broken.png", "f.jpeg", "missing.jpg"} {
		l := New("keep")
		l.items = []Item{{Name: "old"}}
		if err := l.LoadFile(filepath.Join(dir, bad)); err == nil {
			t.Errorf("%s: want error", bad)
		}
		if l.Len() != 0 || l.LastFolder() != "keep" {
			t.Errorf("%s: len %d last %q", bad, l.Len(), l.LastFolder())
		}
	}
}

func TestStateRoundTrip(t *testing.T) {
	path := filepath.Join(t.TempDir(), AppDir, StateFile)
	s, err := LoadState(path)
	if err != nil || s != (State{}) {
		t.Fatalf("missing: %+v, %v", s, err)
	}
	dir := fixture(t)
	l := New("")
	if _, err := l.LoadFolder(dir); err != nil {
		t.Fatal(err)
	}
	if err := SaveState(path, l.State()); err != nil {
		t.Fatal(err)
	}
	s, err = LoadState(path)
	if err != nil || s.LastFolder != dir {
		t.Fatalf("loaded %+v, %v", s, err)
	}
	if New(s.LastFolder).LastFolder() != dir {
		t.Error("New does not keep the folder")
	}
	// No temp files are left behind.
	entries, _ := os.ReadDir(filepath.Dir(path))
	if len(entries) != 1 {
		t.Errorf("dir has %d entries", len(entries))
	}
}

func TestLoadStateErrors(t *testing.T) {
	dir := t.TempDir()
	broken := filepath.Join(dir, "broken.json")
	writeFile(t, broken, "{")
	if s, err := LoadState(broken); err == nil || s != (State{}) {
		t.Errorf("broken: %+v, %v", s, err)
	}
	// A folder cannot be read as a file.
	if s, err := LoadState(dir); err == nil || s != (State{}) {
		t.Errorf("dir: %+v, %v", s, err)
	}
}

func TestSaveStateErrors(t *testing.T) {
	dir := t.TempDir()
	file := filepath.Join(dir, "file")
	writeFile(t, file, "x")
	// The parent is a file, so the folder cannot be made.
	if err := SaveState(filepath.Join(file, "sub", StateFile), State{}); err == nil {
		t.Error("mkdir: want error")
	}
	// The target is a non-empty folder, so rename fails.
	target := filepath.Join(dir, "target")
	writeFile(t, filepath.Join(target, "keep"), "x")
	if err := SaveState(target, State{}); err == nil {
		t.Error("rename: want error")
	}
}
