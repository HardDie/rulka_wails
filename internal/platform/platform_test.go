package platform

import (
	"os"
	"path/filepath"
	"slices"
	"testing"
	"time"
)

func TestExecutable(t *testing.T) {
	exe, err := Executable()
	if err != nil {
		t.Fatal(err)
	}
	if !filepath.IsAbs(exe) {
		t.Errorf("not absolute: %s", exe)
	}
	if real, _ := filepath.EvalSymlinks(exe); real != exe {
		t.Errorf("symlink left: %s -> %s", exe, real)
	}
}

func TestCommand(t *testing.T) {
	c := command("darwin", "/Applications/Rulka.app", []string{"-x", "y"})
	// Args, not Path: Path is resolved via PATH and may be "open.exe" on a Windows runner.
	if !slices.Equal(c.Args, []string{"open", "-n", "/Applications/Rulka.app", "--args", "-x", "y"}) {
		t.Errorf("bundle: %v", c.Args)
	}
	for _, goos := range []string{"darwin", "linux", "windows"} {
		c = command(goos, "/opt/rulka", []string{"a"})
		if c.Path != "/opt/rulka" || !slices.Equal(c.Args, []string{"/opt/rulka", "a"}) {
			t.Errorf("%s: %v", goos, c.Args)
		}
	}
	if GOOS == "" || GOARCH == "" {
		t.Error("empty platform")
	}
}

// Launch starts the test binary as a helper that writes its args to a file.
func TestLaunch(t *testing.T) {
	exe, err := Executable()
	if err != nil {
		t.Fatal(err)
	}
	out := filepath.Join(t.TempDir(), "args")
	t.Setenv("RULKA_LAUNCH_OUT", out)
	if err := Launch(exe, []string{"-test.run=^TestHelperLaunched$", "--", "x y"}); err != nil {
		t.Fatal(err)
	}
	deadline := time.Now().Add(20 * time.Second)
	for time.Now().Before(deadline) {
		if b, err := os.ReadFile(out); err == nil && string(b) == "x y\n" {
			return
		}
		time.Sleep(50 * time.Millisecond)
	}
	t.Fatal("launched process did not write its args")
}

// TestHelperLaunched is the process TestLaunch starts.
func TestHelperLaunched(t *testing.T) {
	out := os.Getenv("RULKA_LAUNCH_OUT")
	if out == "" {
		t.Skip("helper process only")
	}
	args := os.Args[slices.Index(os.Args, "--")+1:]
	tmp := out + ".tmp"
	os.WriteFile(tmp, []byte(args[0]+"\n"), 0o644)
	os.Rename(tmp, out)
}

func TestLaunchMissing(t *testing.T) {
	if err := Launch(filepath.Join(t.TempDir(), "missing"), nil); err == nil {
		t.Error("missing program started")
	}
}
