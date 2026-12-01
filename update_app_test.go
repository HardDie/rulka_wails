package main

import (
	"context"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"

	"rulka_wails/bindings"
	"rulka_wails/internal/platform"
	"rulka_wails/internal/update"
)

// A dev build binds the updater in the dev state, for this platform.
func TestAppUpdateBinding(t *testing.T) {
	a := newApp(tempPaths(t), &appRuntime{}, nil)
	if a.Update.Version() != AppVersion || a.Update.Status().State != bindings.UpdateDev {
		t.Errorf("update %+v", a.Update.Status())
	}
	if a.updater.GOOS != platform.GOOS || a.updater.GOARCH != platform.GOARCH || a.updater.Exe == "" {
		t.Errorf("updater %+v", a.updater)
	}
	// Not a release: cleanup does nothing, without waiting.
	start := time.Now()
	a.cleanupUpdate(3, time.Second)
	if time.Since(start) > 500*time.Millisecond {
		t.Error("dev cleanup waited")
	}
}

// Restart quits; shutdown then starts the new app with the same args.
func TestAppRelaunchAfterShutdown(t *testing.T) {
	a := newApp(tempPaths(t), &appRuntime{}, nil)
	var order []string
	var gotArgs []string
	a.quit = func() { order = append(order, "quit") }
	a.launch = func(path string, args []string) error {
		order = append(order, "launch "+path)
		gotArgs = args
		return nil
	}
	a.shutdown(context.Background())
	if len(order) != 0 {
		t.Fatalf("launched without an update: %v", order)
	}
	a.quitAndLaunch("/apps/Rulka.app")
	a.shutdown(context.Background())
	if !slices.Equal(order, []string{"quit", "launch /apps/Rulka.app"}) || !slices.Equal(gotArgs, os.Args[1:]) {
		t.Errorf("order %v, args %v", order, gotArgs)
	}
	// A failed start is logged only.
	a.launch = func(string, []string) error { return os.ErrNotExist }
	a.startRelaunch()
}

// A release build removes what an update left next to the app.
func TestAppCleanupUpdate(t *testing.T) {
	dir := t.TempDir()
	exe := filepath.Join(dir, "rulka")
	os.WriteFile(exe, []byte("app"), 0o755)
	os.Mkdir(filepath.Join(dir, update.StagePrefix+"1"), 0o755)
	os.WriteFile(exe+update.OldSuffix, []byte("old"), 0o755)
	a := &App{updater: &update.Updater{Current: "0.2.0", GOOS: "linux", GOARCH: "amd64", Exe: exe}}
	a.cleanupUpdate(1, 0)
	if entries, _ := os.ReadDir(dir); len(entries) != 1 {
		t.Errorf("left %v", entries)
	}
	// It gives up after its tries.
	a.updater.GOOS = "plan9"
	a.cleanupUpdate(2, time.Millisecond)
}

// frontend/e2e/wails-mock.ts repeats the update event and state names.
func TestFrontendUpdateNames(t *testing.T) {
	src, err := os.ReadFile(filepath.Join("frontend", "e2e", "wails-mock.ts"))
	if err != nil {
		t.Fatal(err)
	}
	want := []string{"'" + bindings.UpdateStatusEvent + "'"}
	for _, s := range []string{bindings.UpdateIdle, bindings.UpdateChecking, bindings.UpdateUpToDate,
		bindings.UpdateAvailable, bindings.UpdateDownloading, bindings.UpdateReady, bindings.UpdateError, bindings.UpdateDev} {
		want = append(want, "'"+s+"'")
	}
	for _, w := range want {
		if !strings.Contains(string(src), w) {
			t.Errorf("wails-mock.ts lacks %s", w)
		}
	}
}
