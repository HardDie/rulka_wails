package update

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

// StagePrefix names the stage folders next to the app.
const StagePrefix = ".rulka-update-"

// OldSuffix marks the app that was swapped out; the next start removes it.
const OldSuffix = ".old"

// Install is where the running app lives.
type Install struct {
	Kind Kind
	// Path is the exe, the binary, or the .app bundle.
	Path string
}

// ErrNotBundle: on macOS the executable is not inside a .app.
var ErrNotBundle = errors.New("update: the app is not in a .app bundle")

// ErrNotWritable: the app's folder cannot be written; update by hand.
var ErrNotWritable = errors.New("update: cannot write to the app's folder")

// Locate finds the install from the executable path (os.Executable).
// Symlinks are resolved. For KindBundle it walks up from
// X.app/Contents/MacOS/<exe> to X.app.
func Locate(exe string, kind Kind) (Install, error) {
	if exe == "" {
		return Install{}, errors.New("update: unknown executable path")
	}
	exe, err := filepath.EvalSymlinks(exe)
	if err != nil {
		return Install{}, err
	}
	if kind != KindBundle {
		return Install{Kind: kind, Path: exe}, nil
	}
	macos := filepath.Dir(exe)
	contents := filepath.Dir(macos)
	app := filepath.Dir(contents)
	if filepath.Base(macos) != "MacOS" || filepath.Base(contents) != "Contents" || filepath.Ext(app) != ".app" {
		return Install{}, fmt.Errorf("%w: %s", ErrNotBundle, exe)
	}
	return Install{Kind: kind, Path: app}, nil
}

// Dir is the folder that holds the app.
func (in Install) Dir() string { return filepath.Dir(in.Path) }

// Old is where Replace moves the previous exe or bundle.
func (in Install) Old() string { return in.Path + OldSuffix }

// Stage makes an empty stage folder in Dir, so the final renames stay
// on one file system. It fails with ErrNotWritable when Dir is read-only.
func (in Install) Stage() (string, error) {
	dir, err := os.MkdirTemp(in.Dir(), StagePrefix+"*")
	if err != nil {
		return "", fmt.Errorf("%w: %s: %v", ErrNotWritable, in.Dir(), err)
	}
	return dir, nil
}

// CheckWritable is Stage without keeping the folder.
func (in Install) CheckWritable() error {
	dir, err := in.Stage()
	if err != nil {
		return err
	}
	return os.Remove(dir)
}

// Replace puts the staged app at in.Path.
//   - KindBinary: one atomic rename over the old binary.
//   - KindExe, KindBundle: the old app goes to Old() first, so a
//     running Windows exe can be replaced; a failed swap moves it back.
//
// staged must be in Dir (see Stage).
func Replace(in Install, staged string) error {
	st, err := os.Stat(staged)
	if err != nil {
		return err
	}
	if (in.Kind == KindBundle) != st.IsDir() {
		return fmt.Errorf("update: staged %s is the wrong kind of file", staged)
	}
	if in.Kind == KindBinary {
		perm := st.Mode().Perm()
		if perm&0o100 == 0 {
			perm |= 0o755
		}
		if err := os.Chmod(staged, perm); err != nil {
			return err
		}
		return os.Rename(staged, in.Path)
	}
	old := in.Old()
	if err := os.RemoveAll(old); err != nil {
		return fmt.Errorf("update: remove %s: %w", old, err)
	}
	if err := os.Rename(in.Path, old); err != nil && !errors.Is(err, os.ErrNotExist) {
		return fmt.Errorf("update: move the old app aside: %w", err)
	}
	if err := os.Rename(staged, in.Path); err != nil {
		if rerr := os.Rename(old, in.Path); rerr != nil {
			return fmt.Errorf("update: %w; restore failed: %v (old app at %s)", err, rerr, old)
		}
		return fmt.Errorf("update: put the new app in place: %w", err)
	}
	return nil
}

// Cleanup removes what an earlier update left: Old() and stage folders.
// On Windows the old exe may still be closing; the caller retries.
func Cleanup(in Install) error {
	var errs []error
	if err := os.RemoveAll(in.Old()); err != nil {
		errs = append(errs, err)
	}
	entries, err := os.ReadDir(in.Dir())
	if err != nil {
		return errors.Join(append(errs, err)...)
	}
	for _, e := range entries {
		if e.IsDir() && strings.HasPrefix(e.Name(), StagePrefix) {
			if err := os.RemoveAll(filepath.Join(in.Dir(), e.Name())); err != nil {
				errs = append(errs, err)
			}
		}
	}
	return errors.Join(errs...)
}
