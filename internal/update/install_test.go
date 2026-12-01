package update

import (
	"bufio"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestLocate(t *testing.T) {
	dir := t.TempDir()
	real, _ := filepath.EvalSymlinks(dir)
	for _, goos := range []string{"linux", "windows", "darwin"} {
		p, _ := PackageFor(goos, "amd64")
		d := filepath.Join(dir, goos)
		exe := installed(t, d, p, "old")
		in, err := Locate(exe, p.Kind)
		if err != nil {
			t.Fatalf("%s: %v", goos, err)
		}
		want := filepath.Join(real, goos, p.Payload)
		if in.Path != want || in.Kind != p.Kind || in.Dir() != filepath.Join(real, goos) || in.Old() != want+".old" {
			t.Errorf("%s: %+v, want %s", goos, in, want)
		}
	}
	// A plain binary is not a bundle.
	exe := filepath.Join(dir, "linux", "rulka")
	if _, err := Locate(exe, KindBundle); !errors.Is(err, ErrNotBundle) {
		t.Errorf("not a bundle: err = %v", err)
	}
	if _, err := Locate("", KindBinary); err == nil {
		t.Error("empty path accepted")
	}
	if _, err := Locate(filepath.Join(dir, "missing"), KindBinary); err == nil {
		t.Error("missing path accepted")
	}
}

func TestLocateSymlink(t *testing.T) {
	canSymlink(t)
	dir := t.TempDir()
	p, _ := PackageFor("linux", "amd64")
	exe := installed(t, filepath.Join(dir, "opt"), p, "old")
	link := filepath.Join(dir, "rulka-link")
	if err := os.Symlink(exe, link); err != nil {
		t.Fatal(err)
	}
	in, err := Locate(link, KindBinary)
	real, _ := filepath.EvalSymlinks(exe)
	if err != nil || in.Path != real {
		t.Errorf("Locate = %+v, %v; want %s", in, err, real)
	}
}

func TestStageNotWritable(t *testing.T) {
	dir := t.TempDir()
	p, _ := PackageFor("linux", "amd64")
	in, _ := Locate(installed(t, dir, p, "old"), p.Kind)
	if err := in.CheckWritable(); err != nil {
		t.Fatalf("writable: %v", err)
	}
	if entries, _ := os.ReadDir(dir); len(entries) != 1 {
		t.Errorf("probe left behind: %v", entries)
	}
	readOnly(t, dir)
	if err := in.CheckWritable(); !errors.Is(err, ErrNotWritable) {
		t.Errorf("read-only: err = %v", err)
	}
}

// stageApp puts a new app of kind into a stage folder next to in.
func stageApp(t *testing.T, in Install, p Package, body string) string {
	t.Helper()
	stage, err := in.Stage()
	if err != nil {
		t.Fatal(err)
	}
	exe := installed(t, stage, p, body)
	if p.Kind == KindBundle {
		return filepath.Join(stage, p.Payload)
	}
	return exe
}

// appBody reads the executable of the app at in.Path.
func appBody(t *testing.T, in Install) string {
	if in.Kind == KindBundle {
		return readFile(t, filepath.Join(in.Path, "Contents", "MacOS", "Rulka"))
	}
	return readFile(t, in.Path)
}

func TestReplaceEachKind(t *testing.T) {
	for _, goos := range []string{"linux", "windows", "darwin"} {
		p, _ := PackageFor(goos, "amd64")
		dir := t.TempDir()
		in, _ := Locate(installed(t, dir, p, "old"), p.Kind)
		staged := stageApp(t, in, p, "new")
		if p.Kind == KindBinary {
			os.Chmod(staged, 0o644)
		}
		if err := Replace(in, staged); err != nil {
			t.Fatalf("%s: %v", goos, err)
		}
		if appBody(t, in) != "new" {
			t.Errorf("%s: not replaced", goos)
		}
		_, oldErr := os.Stat(in.Old())
		if p.Kind == KindBinary {
			if oldErr == nil {
				t.Errorf("%s: .old left", goos)
			}
			if st, _ := os.Stat(in.Path); os.PathSeparator == '/' && st.Mode().Perm() != 0o755 {
				t.Errorf("%s: mode %v", goos, st.Mode())
			}
		} else if got := appBody(t, Install{Kind: p.Kind, Path: in.Old()}); got != "old" {
			t.Errorf("%s: .old holds %q", goos, got)
		}
		// A second update replaces the leftover .old.
		if err := Replace(in, stageApp(t, in, p, "newer")); err != nil || appBody(t, in) != "newer" {
			t.Errorf("%s: second replace: %v", goos, err)
		}
		if err := Cleanup(in); err != nil {
			t.Errorf("%s: cleanup: %v", goos, err)
		}
		entries, _ := os.ReadDir(dir)
		if len(entries) != 1 || entries[0].Name() != p.Payload {
			t.Errorf("%s: after cleanup: %v", goos, entries)
		}
	}
}

// The Windows trick: the exe is renamed while it runs. The test binary
// is copied in as the app and started, then replaced.
func TestReplaceRunningExe(t *testing.T) {
	for _, goos := range []string{"windows"} {
		p, _ := PackageFor(goos, "amd64")
		dir := t.TempDir()
		self, err := os.Executable()
		if err != nil {
			t.Fatal(err)
		}
		data, err := os.ReadFile(self)
		if err != nil {
			t.Fatal(err)
		}
		exe := filepath.Join(dir, p.Payload)
		if err := os.WriteFile(exe, data, 0o755); err != nil {
			t.Fatal(err)
		}
		cmd := exec.Command(exe, "-test.run=^TestHelperRunning$")
		cmd.Env = append(os.Environ(), "RULKA_UPDATE_HELPER=1")
		out, _ := cmd.StdoutPipe()
		if err := cmd.Start(); err != nil {
			t.Fatal(err)
		}
		line, _ := bufio.NewReader(out).ReadString('\n')
		if !strings.HasPrefix(line, "ready") {
			t.Fatalf("helper said %q", line)
		}
		in, _ := Locate(exe, p.Kind)
		err = Replace(in, stageApp(t, in, p, "new"))
		cmd.Process.Kill()
		cmd.Wait()
		if err != nil {
			t.Fatalf("%s: %v", goos, err)
		}
		if appBody(t, in) != "new" {
			t.Errorf("%s: not replaced", goos)
		}
	}
}

// TestHelperRunning is the running app of TestReplaceRunningExe.
func TestHelperRunning(t *testing.T) {
	if os.Getenv("RULKA_UPDATE_HELPER") != "1" {
		t.Skip("helper process only")
	}
	fmt.Println("ready")
	time.Sleep(time.Minute)
}

func TestReplaceErrors(t *testing.T) {
	for _, goos := range []string{"linux", "windows", "darwin"} {
		p, _ := PackageFor(goos, "amd64")
		in, _ := Locate(installed(t, t.TempDir(), p, "old"), p.Kind)
		if err := Replace(in, filepath.Join(in.Dir(), "missing")); err == nil {
			t.Errorf("%s: missing staged accepted", goos)
		}
		// A bundle where a file is expected, and the other way round.
		stage, _ := in.Stage()
		wrong := filepath.Join(stage, "wrong")
		if p.Kind == KindBundle {
			writeFile(t, wrong, "x", 0o755)
		} else {
			os.Mkdir(wrong, 0o755)
		}
		if err := Replace(in, wrong); err == nil {
			t.Errorf("%s: wrong kind accepted", goos)
		}
		if appBody(t, in) != "old" {
			t.Errorf("%s: old app damaged", goos)
		}
	}
}

// A swap whose second rename fails puts the old app back.
func TestReplaceRollback(t *testing.T) {
	p, _ := PackageFor("darwin", "arm64")
	dir := t.TempDir()
	in, _ := Locate(installed(t, dir, p, "old"), p.Kind)
	staged := stageApp(t, in, p, "new")
	// The new bundle sits inside the old one: moving the old one away
	// takes the staged path with it, so the second rename fails.
	inside := filepath.Join(in.Path, "Contents", "staged.app")
	if err := os.Rename(staged, inside); err != nil {
		t.Fatal(err)
	}
	if err := Replace(in, inside); err == nil {
		t.Fatal("replace succeeded")
	}
	if appBody(t, in) != "old" {
		t.Error("old app not restored")
	}
}

func TestReplaceMissingOld(t *testing.T) {
	// A first install: nothing at Path yet.
	p, _ := PackageFor("windows", "amd64")
	dir := t.TempDir()
	in := Install{Kind: p.Kind, Path: filepath.Join(dir, p.Payload)}
	staged := filepath.Join(dir, "staged.exe")
	writeFile(t, staged, "new", 0o755)
	if err := Replace(in, staged); err != nil || appBody(t, in) != "new" {
		t.Errorf("err = %v", err)
	}
}

func TestCleanupMissingDir(t *testing.T) {
	in := Install{Kind: KindBinary, Path: filepath.Join(t.TempDir(), "gone", "rulka")}
	if err := Cleanup(in); err == nil {
		t.Error("missing dir: no error")
	}
}
