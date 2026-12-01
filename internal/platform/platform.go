// Package platform holds the code that differs per OS (CLAUDE.md §2.6).
// The updater (ADR 021) uses it to name this platform, find its own
// executable and start the new app.
package platform

import (
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
)

// GOOS and GOARCH are the platform this binary was built for.
const (
	GOOS   = runtime.GOOS
	GOARCH = runtime.GOARCH
)

// Executable is os.Executable with symlinks resolved.
func Executable() (string, error) {
	exe, err := os.Executable()
	if err != nil {
		return "", err
	}
	return filepath.EvalSymlinks(exe)
}

// Launch starts the app at path with args and does not wait for it.
// The new process outlives this one.
// On macOS a .app bundle is opened by LaunchServices as a new instance.
func Launch(path string, args []string) error {
	cmd := command(GOOS, path, args)
	detach(cmd)
	if err := cmd.Start(); err != nil {
		return err
	}
	return cmd.Process.Release()
}

// command is the process that starts path on goos.
func command(goos, path string, args []string) *exec.Cmd {
	if goos == "darwin" && strings.HasSuffix(path, ".app") {
		return exec.Command("open", append([]string{"-n", path, "--args"}, args...)...)
	}
	cmd := exec.Command(path, args...)
	cmd.Stdin, cmd.Stdout, cmd.Stderr = nil, nil, nil
	return cmd
}
