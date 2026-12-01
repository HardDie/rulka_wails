package update

import (
	"archive/tar"
	"errors"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// extractBytes writes data as an archive and unpacks it into a new folder.
func extractBytes(t *testing.T, ext string, data []byte, lim Limits) (string, error) {
	t.Helper()
	dir := t.TempDir()
	archive := filepath.Join(dir, "pkg"+ext)
	if err := os.WriteFile(archive, data, 0o644); err != nil {
		t.Fatal(err)
	}
	dest := filepath.Join(dir, "out")
	if err := os.Mkdir(dest, 0o755); err != nil {
		t.Fatal(err)
	}
	return dest, Extract(archive, ext, dest, lim)
}

func build(t *testing.T, ext string, es []entry) []byte {
	if ext == ".zip" {
		return zipBytes(t, es)
	}
	return tarGzBytes(t, es)
}

func canSymlink(t *testing.T) {
	t.Helper()
	dir := t.TempDir()
	if err := os.Symlink("x", filepath.Join(dir, "l")); err != nil {
		t.Skip("no symlinks here:", err)
	}
}

func TestExtractPackage(t *testing.T) {
	v := Version{0, 2, 0}
	for _, goos := range []string{"linux", "windows", "darwin"} {
		p, _ := PackageFor(goos, "amd64")
		dest, err := extractBytes(t, p.Ext, packageBytes(t, p, v, "new app"), DefaultLimits)
		if err != nil {
			t.Fatalf("%s: %v", goos, err)
		}
		top := filepath.Join(dest, p.Dir(v))
		exe := filepath.Join(top, p.Payload)
		if p.Kind == KindBundle {
			exe = filepath.Join(top, p.Payload, "Contents", "MacOS", "Rulka")
		}
		if readFile(t, exe) != "new app" || readFile(t, filepath.Join(top, "NOTICE")) != "Amanwaf" {
			t.Errorf("%s: wrong content", goos)
		}
		st, _ := os.Stat(exe)
		lic, _ := os.Stat(filepath.Join(top, "LICENSE"))
		if os.PathSeparator == '/' && (st.Mode().Perm() != 0o755 || lic.Mode().Perm() != 0o644) {
			t.Errorf("%s: modes %v %v", goos, st.Mode(), lic.Mode())
		}
	}
}

func TestExtractModes(t *testing.T) {
	for _, ext := range []string{".zip", ".tar.gz"} {
		dest, err := extractBytes(t, ext, build(t, ext, []entry{
			{name: "suid", body: "x", mode: 0o4755},
			{name: "nomode", body: "x", mode: 0},
			{name: "ro", body: "x", mode: 0o400},
		}), DefaultLimits)
		if err != nil {
			t.Fatalf("%s: %v", ext, err)
		}
		if os.PathSeparator != '/' {
			continue
		}
		for name, want := range map[string]fs.FileMode{"suid": 0o755, "nomode": 0o644, "ro": 0o600} {
			st, err := os.Stat(filepath.Join(dest, name))
			if err != nil || st.Mode() != want {
				t.Errorf("%s %s: %v %v, want %v", ext, name, st.Mode(), err, want)
			}
		}
	}
}

func TestExtractRejects(t *testing.T) {
	cases := map[string][]entry{
		"dotdot":     {{name: "../evil", body: "x", mode: 0o644}},
		"deep":       {{name: "a/../../evil", body: "x", mode: 0o644}},
		"absolute":   {{name: "/etc/evil", body: "x", mode: 0o644}},
		"backslash":  {{name: "..\\evil", body: "x", mode: 0o644}},
		"volume":     {{name: "C:evil", body: "x", mode: 0o644}},
		"dot":        {{name: "./", mode: fs.ModeDir}},
		"duplicate":  {{name: "a", body: "1", mode: 0o644}, {name: "a", body: "2", mode: 0o644}},
		"link-out":   {{name: "l", body: "../outside", mode: fs.ModeSymlink}},
		"link-abs":   {{name: "l", body: "/etc", mode: fs.ModeSymlink}},
		"link-empty": {{name: "l", body: "", mode: fs.ModeSymlink}},
	}
	for name, es := range cases {
		for _, ext := range []string{".zip", ".tar.gz"} {
			if ext == ".tar.gz" && name == "link-empty" {
				continue // tar cannot hold an empty link name in this builder
			}
			if _, err := extractBytes(t, ext, build(t, ext, es), DefaultLimits); err == nil {
				t.Errorf("%s %s: accepted", name, ext)
			}
		}
	}
}

func TestExtractTarTypes(t *testing.T) {
	for name, flag := range map[string]byte{"hardlink": tar.TypeLink, "char": tar.TypeChar, "fifo": tar.TypeFifo} {
		_, err := extractBytes(t, ".tar.gz", tarGzBytes(t, []entry{{name: "x", body: "target", tar: flag}}), DefaultLimits)
		if !errors.Is(err, ErrUnsafe) {
			t.Errorf("%s: err = %v", name, err)
		}
	}
	_, err := extractBytes(t, ".tar.gz", tarGzBytes(t, []entry{
		{name: "g", tar: tar.TypeXGlobalHeader},
		{name: "a", body: "x", mode: 0o644},
	}), DefaultLimits)
	if err != nil {
		t.Errorf("global header: %v", err)
	}
}

func TestExtractZipOddMode(t *testing.T) {
	_, err := extractBytes(t, ".zip", zipBytes(t, []entry{{name: "dev", mode: fs.ModeDevice | 0o644}}), DefaultLimits)
	if !errors.Is(err, ErrUnsafe) {
		t.Errorf("device: err = %v", err)
	}
}

func TestExtractSymlinks(t *testing.T) {
	canSymlink(t)
	for _, ext := range []string{".zip", ".tar.gz"} {
		// A bundle-style link inside the folder is kept.
		dest, err := extractBytes(t, ext, build(t, ext, []entry{
			{name: "A/Versions/1/bin", body: "x", mode: 0o755},
			{name: "A/Versions/Current", body: "1", mode: fs.ModeSymlink},
		}), DefaultLimits)
		if err != nil {
			t.Fatalf("%s: %v", ext, err)
		}
		if to, err := os.Readlink(filepath.Join(dest, "A", "Versions", "Current")); err != nil || to != "1" {
			t.Errorf("%s: link %q %v", ext, to, err)
		}
		// Nothing may be written through a link, even one that stays inside.
		_, err = extractBytes(t, ext, build(t, ext, []entry{
			{name: "d/", mode: fs.ModeDir},
			{name: "l", body: "d", mode: fs.ModeSymlink},
			{name: "l/x", body: "x", mode: 0o644},
		}), DefaultLimits)
		if !errors.Is(err, ErrUnsafe) {
			t.Errorf("%s: through link: err = %v", ext, err)
		}
		// A file over an existing link fails (O_EXCL).
		_, err = extractBytes(t, ext, build(t, ext, []entry{
			{name: "l", body: "x", mode: fs.ModeSymlink},
			{name: "l", body: "x", mode: 0o644},
		}), DefaultLimits)
		if err == nil {
			t.Errorf("%s: file over link accepted", ext)
		}
	}
}

func TestExtractLimits(t *testing.T) {
	for _, ext := range []string{".zip", ".tar.gz"} {
		many := []entry{{name: "a", mode: 0o644}, {name: "b", mode: 0o644}, {name: "c", mode: 0o644}}
		if _, err := extractBytes(t, ext, build(t, ext, many), Limits{Files: 2, Bytes: 100}); !errors.Is(err, ErrTooLarge) {
			t.Errorf("%s files: err = %v", ext, err)
		}
		big := []entry{{name: "a", body: strings.Repeat("x", 60), mode: 0o644}, {name: "b", body: strings.Repeat("x", 60), mode: 0o644}}
		if _, err := extractBytes(t, ext, build(t, ext, big), Limits{Files: 10, Bytes: 100}); !errors.Is(err, ErrTooLarge) {
			t.Errorf("%s bytes: err = %v", ext, err)
		}
		if _, err := extractBytes(t, ext, build(t, ext, big), Limits{Files: 10, Bytes: 120}); err != nil {
			t.Errorf("%s at limit: %v", ext, err)
		}
	}
}

func TestExtractBadArchive(t *testing.T) {
	if _, err := extractBytes(t, ".rar", []byte("x"), DefaultLimits); err == nil {
		t.Error("unknown type accepted")
	}
	for _, ext := range []string{".zip", ".tar.gz"} {
		if _, err := extractBytes(t, ext, []byte("not an archive"), DefaultLimits); err == nil {
			t.Errorf("%s: garbage accepted", ext)
		}
	}
	// gzip of garbage: the tar reader fails.
	if _, err := extractBytes(t, ".tar.gz", gzipOf(t, "garbage that is not tar at all, but long enough to read a header from it"+strings.Repeat("!", 600)), DefaultLimits); err == nil {
		t.Error("gzip garbage accepted")
	}
	if err := Extract(filepath.Join(t.TempDir(), "missing.zip"), ".zip", t.TempDir(), DefaultLimits); err == nil {
		t.Error("missing zip accepted")
	}
	if err := Extract(filepath.Join(t.TempDir(), "missing.tar.gz"), ".tar.gz", t.TempDir(), DefaultLimits); err == nil {
		t.Error("missing tar accepted")
	}
}
