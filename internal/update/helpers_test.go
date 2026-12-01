package update

import (
	"archive/tar"
	"archive/zip"
	"bytes"
	"compress/gzip"
	"io/fs"
	"os"
	"path/filepath"
	"testing"
)

// entry is one archive member for the test builders.
type entry struct {
	name string
	body string
	mode fs.FileMode // fs.ModeDir, fs.ModeSymlink (body is the target) or perm bits
	tar  byte        // tar type flag override
}

func zipBytes(t *testing.T, es []entry) []byte {
	t.Helper()
	var b bytes.Buffer
	w := zip.NewWriter(&b)
	for _, e := range es {
		h := &zip.FileHeader{Name: e.name, Method: zip.Deflate}
		h.SetMode(e.mode)
		f, err := w.CreateHeader(h)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := f.Write([]byte(e.body)); err != nil {
			t.Fatal(err)
		}
	}
	if err := w.Close(); err != nil {
		t.Fatal(err)
	}
	return b.Bytes()
}

func tarGzBytes(t *testing.T, es []entry) []byte {
	t.Helper()
	var b bytes.Buffer
	gz := gzip.NewWriter(&b)
	w := tar.NewWriter(gz)
	for _, e := range es {
		h := &tar.Header{Name: e.name, Mode: int64(e.mode.Perm()), Typeflag: tar.TypeReg, Size: int64(len(e.body))}
		switch {
		case e.tar != 0:
			h.Typeflag, h.Size, h.Linkname = e.tar, 0, e.body
		case e.mode&fs.ModeDir != 0:
			h.Typeflag, h.Size, h.Mode = tar.TypeDir, 0, 0o755
		case e.mode&fs.ModeSymlink != 0:
			h.Typeflag, h.Size, h.Linkname = tar.TypeSymlink, 0, e.body
		}
		if err := w.WriteHeader(h); err != nil {
			t.Fatal(err)
		}
		if h.Typeflag == tar.TypeReg {
			if _, err := w.Write([]byte(e.body)); err != nil {
				t.Fatal(err)
			}
		}
	}
	if err := w.Close(); err != nil {
		t.Fatal(err)
	}
	if err := gz.Close(); err != nil {
		t.Fatal(err)
	}
	return b.Bytes()
}

// packageEntries is a release package as build.sh makes it.
func packageEntries(p Package, v Version, app string) []entry {
	top := p.Dir(v) + "/"
	es := []entry{{name: top, mode: fs.ModeDir}}
	if p.Kind == KindBundle {
		es = append(es,
			entry{name: top + p.Payload + "/", mode: fs.ModeDir},
			entry{name: top + p.Payload + "/Contents/", mode: fs.ModeDir},
			entry{name: top + p.Payload + "/Contents/Info.plist", body: "<plist/>", mode: 0o644},
			entry{name: top + p.Payload + "/Contents/MacOS/Rulka", body: app, mode: 0o755},
		)
	} else {
		es = append(es, entry{name: top + p.Payload, body: app, mode: 0o755})
	}
	return append(es,
		entry{name: top + "LICENSE", body: "GPLv3", mode: 0o644},
		entry{name: top + "NOTICE", body: "Amanwaf", mode: 0o644})
}

func packageBytes(t *testing.T, p Package, v Version, app string) []byte {
	es := packageEntries(p, v, app)
	if p.Ext == ".zip" {
		return zipBytes(t, es)
	}
	return tarGzBytes(t, es)
}

func writeFile(t *testing.T, path, body string, perm fs.FileMode) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte(body), perm); err != nil {
		t.Fatal(err)
	}
}

func readFile(t *testing.T, path string) string {
	t.Helper()
	b, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	return string(b)
}

// installed lays out the running app of kind under dir and returns
// the executable path, as os.Executable gives it.
func installed(t *testing.T, dir string, p Package, body string) string {
	t.Helper()
	if p.Kind == KindBundle {
		app := filepath.Join(dir, p.Payload)
		writeFile(t, filepath.Join(app, "Contents", "Info.plist"), "<plist/>", 0o644)
		exe := filepath.Join(app, "Contents", "MacOS", "Rulka")
		writeFile(t, exe, body, 0o755)
		return exe
	}
	exe := filepath.Join(dir, p.Payload)
	writeFile(t, exe, body, 0o755)
	return exe
}

// readOnly makes dir unwritable or skips the test where that cannot be
// done (Windows ignores directory modes; root writes anyway).
func readOnly(t *testing.T, dir string) {
	t.Helper()
	if err := os.Chmod(dir, 0o555); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { os.Chmod(dir, 0o755) })
	if f, err := os.CreateTemp(dir, "probe"); err == nil {
		f.Close()
		os.Remove(f.Name())
		t.Skip("directory stays writable here")
	}
}

func gzipOf(t *testing.T, s string) []byte {
	t.Helper()
	var b bytes.Buffer
	w := gzip.NewWriter(&b)
	w.Write([]byte(s))
	w.Close()
	return b.Bytes()
}
