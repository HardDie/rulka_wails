package update

import (
	"archive/tar"
	"archive/zip"
	"compress/gzip"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path"
	"path/filepath"
	"strings"
)

// Limits bound what an archive may unpack to.
type Limits struct {
	// Files is the most entries.
	Files int
	// Bytes is the most bytes of file content.
	Bytes int64
}

// DefaultLimits are far above a Rulka package (tens of MB, a few files).
var DefaultLimits = Limits{Files: 10000, Bytes: 1 << 30}

// ErrUnsafe: an archive entry would land outside the target folder,
// or is a kind of file the updater does not write.
var ErrUnsafe = errors.New("update: unsafe archive entry")

// Extract unpacks a ".zip" or ".tar.gz" archive into dest, which must be
// an empty folder. It rejects absolute paths, "..", hard links, devices,
// symlinks that point outside dest, and anything written through a symlink.
// Modes keep their permission bits; set-id bits are dropped.
func Extract(archive, ext, dest string, lim Limits) error {
	x := &extractor{dest: dest, lim: lim, links: map[string]bool{}}
	switch ext {
	case ".zip":
		return x.zip(archive)
	case ".tar.gz":
		return x.tarGz(archive)
	}
	return fmt.Errorf("update: unknown archive type %q", ext)
}

type extractor struct {
	dest  string
	lim   Limits
	files int
	bytes int64
	// links are the slash paths of symlinks made so far.
	links map[string]bool
}

// clean checks an entry name and returns it as a clean slash path.
func (x *extractor) clean(name string) (string, error) {
	n := strings.ReplaceAll(name, "\\", "/")
	if strings.HasPrefix(n, "/") || strings.Contains(n, ":") {
		return "", fmt.Errorf("%w: %q", ErrUnsafe, name)
	}
	n = path.Clean(n)
	if n == "." || n == ".." || strings.HasPrefix(n, "../") {
		return "", fmt.Errorf("%w: %q", ErrUnsafe, name)
	}
	for p := path.Dir(n); p != "."; p = path.Dir(p) {
		if x.links[p] {
			return "", fmt.Errorf("%w: %q is under a symlink", ErrUnsafe, name)
		}
	}
	if x.files++; x.files > x.lim.Files {
		return "", fmt.Errorf("%w: more than %d entries", ErrTooLarge, x.lim.Files)
	}
	return n, nil
}

func (x *extractor) target(n string) string {
	return filepath.Join(x.dest, filepath.FromSlash(n))
}

func (x *extractor) dir(n string) error {
	return os.MkdirAll(x.target(n), 0o755)
}

func (x *extractor) file(n string, mode fs.FileMode, r io.Reader) error {
	t := x.target(n)
	if err := os.MkdirAll(filepath.Dir(t), 0o755); err != nil {
		return err
	}
	perm := mode.Perm() | 0o600
	if mode.Perm() == 0 {
		perm = 0o644
	}
	// O_EXCL: a second entry with the same name, or one over a symlink, fails.
	f, err := os.OpenFile(t, os.O_WRONLY|os.O_CREATE|os.O_EXCL, perm)
	if err != nil {
		return err
	}
	left := x.lim.Bytes - x.bytes
	k, err := io.Copy(f, io.LimitReader(r, left+1))
	x.bytes += k
	if cerr := f.Close(); err == nil {
		err = cerr
	}
	if err != nil {
		return err
	}
	if k > left {
		return fmt.Errorf("%w: more than %d bytes unpacked", ErrTooLarge, x.lim.Bytes)
	}
	// OpenFile applies the umask; set the archive's bits.
	return os.Chmod(t, perm)
}

func (x *extractor) symlink(n, to string) error {
	to = strings.ReplaceAll(to, "\\", "/")
	if to == "" || strings.HasPrefix(to, "/") || strings.Contains(to, ":") {
		return fmt.Errorf("%w: link %q -> %q", ErrUnsafe, n, to)
	}
	if r := path.Join(path.Dir(n), to); r == ".." || strings.HasPrefix(r, "../") {
		return fmt.Errorf("%w: link %q -> %q", ErrUnsafe, n, to)
	}
	t := x.target(n)
	if err := os.MkdirAll(filepath.Dir(t), 0o755); err != nil {
		return err
	}
	if err := os.Symlink(filepath.FromSlash(to), t); err != nil {
		return err
	}
	x.links[n] = true
	return nil
}

func (x *extractor) zip(archive string) error {
	r, err := zip.OpenReader(archive)
	if err != nil {
		return err
	}
	defer r.Close()
	for _, f := range r.File {
		if err := x.zipEntry(f); err != nil {
			return err
		}
	}
	return nil
}

func (x *extractor) zipEntry(f *zip.File) error {
	n, err := x.clean(f.Name)
	if err != nil {
		return err
	}
	mode := f.Mode()
	switch {
	case mode.IsDir() || strings.HasSuffix(f.Name, "/"):
		return x.dir(n)
	case mode&fs.ModeSymlink != 0:
		rc, err := f.Open()
		if err != nil {
			return err
		}
		defer rc.Close()
		to, err := io.ReadAll(io.LimitReader(rc, 4096))
		if err != nil {
			return err
		}
		return x.symlink(n, string(to))
	case mode.IsRegular():
		rc, err := f.Open()
		if err != nil {
			return err
		}
		defer rc.Close()
		return x.file(n, mode, rc)
	}
	return fmt.Errorf("%w: %q has mode %v", ErrUnsafe, f.Name, mode)
}

func (x *extractor) tarGz(archive string) error {
	f, err := os.Open(archive)
	if err != nil {
		return err
	}
	defer f.Close()
	gz, err := gzip.NewReader(f)
	if err != nil {
		return err
	}
	defer gz.Close()
	tr := tar.NewReader(gz)
	for {
		h, err := tr.Next()
		if err == io.EOF {
			return nil
		}
		if err != nil {
			return err
		}
		if err := x.tarEntry(h, tr); err != nil {
			return err
		}
	}
}

func (x *extractor) tarEntry(h *tar.Header, r io.Reader) error {
	switch h.Typeflag {
	case tar.TypeXGlobalHeader:
		return nil
	case tar.TypeDir, tar.TypeReg, tar.TypeSymlink:
	default:
		return fmt.Errorf("%w: %q has type %q", ErrUnsafe, h.Name, h.Typeflag)
	}
	n, err := x.clean(h.Name)
	if err != nil {
		return err
	}
	switch h.Typeflag {
	case tar.TypeDir:
		return x.dir(n)
	case tar.TypeSymlink:
		return x.symlink(n, h.Linkname)
	}
	return x.file(n, fs.FileMode(h.Mode), r)
}
