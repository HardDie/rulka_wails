package main

import (
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
)

// Every ref-*.png named by a Playwright spec exists in
// frontend/test/ref-captures, and every file there is used by a spec.
func TestCapturesMatchSpecs(t *testing.T) {
	specs, err := filepath.Glob(filepath.Join("frontend", "e2e", "*.ts"))
	if err != nil {
		t.Fatal(err)
	}
	name := regexp.MustCompile(`ref-[a-z0-9-]+\.png`)
	used := map[string]bool{}
	for _, p := range specs {
		data, err := os.ReadFile(p)
		if err != nil {
			t.Fatal(err)
		}
		for _, m := range name.FindAllString(string(data), -1) {
			used[m] = true
		}
	}
	if len(used) == 0 {
		t.Fatal("no ref-*.png named in frontend/e2e")
	}

	entries, err := os.ReadDir(filepath.Join("frontend", "test", "ref-captures"))
	if err != nil {
		t.Fatal(err)
	}
	onDisk := map[string]bool{}
	for _, e := range entries {
		if strings.HasPrefix(e.Name(), "ref-") && strings.HasSuffix(e.Name(), ".png") {
			onDisk[e.Name()] = true
		}
	}

	for _, f := range sorted(used) {
		if !onDisk[f] {
			t.Errorf("a spec names %s, but frontend/test/ref-captures has no such file", f)
		}
	}
	for _, f := range sorted(onDisk) {
		if !used[f] {
			t.Errorf("frontend/test/ref-captures/%s is not used by any spec", f)
		}
	}
}
