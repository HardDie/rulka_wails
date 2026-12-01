package main

import (
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
)

// The auto-roll timer is removed (ADR 018). No Go or frontend source
// may bring back its package, bindings, state field, strings or parts.
// Rulka's generated en.json and ru.json keep their TIMER_ keys.
func TestNoAutoRollTimer(t *testing.T) {
	gone := regexp.MustCompile(`(?i)auto-?roll|PORT_TIMER_|TimerToggle|TimerStop\b|TimerSwitchDirection|SetTimer(Clock|Period)|TimerInput|TimerSounds|lib/timer`)
	self := "timer_removed_test.go"
	roots := []string{".", filepath.Join("frontend", "src"), filepath.Join("frontend", "e2e"),
		filepath.Join("frontend", "test"), filepath.Join("frontend", "wailsjs")}
	seen := map[string]bool{}
	for _, root := range roots {
		err := filepath.WalkDir(root, func(p string, d fs.DirEntry, err error) error {
			if err != nil {
				return err
			}
			if d.IsDir() {
				// The root walk covers Go only; frontend has its own roots.
				if root == "." && p != "." && (strings.HasPrefix(d.Name(), ".") ||
					d.Name() == "frontend" || d.Name() == "re" || d.Name() == "docs" || d.Name() == "build") {
					return filepath.SkipDir
				}
				return nil
			}
			ext := filepath.Ext(p)
			if root == "." && ext != ".go" || p == self || seen[p] {
				return nil
			}
			switch ext {
			case ".go", ".ts", ".js", ".svelte", ".json", ".css", ".html":
			default:
				return nil
			}
			seen[p] = true
			data, err := os.ReadFile(p)
			if err != nil {
				return err
			}
			if m := gone.Find(data); m != nil {
				t.Errorf("%s still names the removed timer: %q", p, m)
			}
			return nil
		})
		if err != nil {
			t.Fatal(err)
		}
	}
	if len(seen) < 50 {
		t.Fatalf("only %d files scanned", len(seen))
	}
	if _, err := os.Stat(filepath.Join("internal", "autoroll")); err == nil {
		t.Error("internal/autoroll still exists")
	}
}
