package main

import (
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
)

// Every row of docs/wiki/Reference-Captures.md names an image that exists,
// and every docs/wiki/images/ref-*.png is listed there.
func TestCapturesDocMatchesFiles(t *testing.T) {
	doc, err := os.ReadFile(filepath.Join("docs", "wiki", "Reference-Captures.md"))
	if err != nil {
		t.Fatal(err)
	}
	row := regexp.MustCompile("(?m)^\\| `(ref-[^`]+\\.png)` \\|")
	listed := map[string]bool{}
	for _, m := range row.FindAllStringSubmatch(string(doc), -1) {
		listed[m[1]] = true
	}
	if len(listed) == 0 {
		t.Fatal("no image rows found in Reference-Captures.md")
	}

	dir := filepath.Join("docs", "wiki", "images")
	entries, err := os.ReadDir(dir)
	if err != nil {
		t.Fatal(err)
	}
	onDisk := map[string]bool{}
	for _, e := range entries {
		if strings.HasPrefix(e.Name(), "ref-") && strings.HasSuffix(e.Name(), ".png") {
			onDisk[e.Name()] = true
		}
	}

	for _, f := range sorted(listed) {
		if !onDisk[f] {
			t.Errorf("Reference-Captures.md lists %s, but it is missing", f)
		}
	}
	for _, f := range sorted(onDisk) {
		if !listed[f] {
			t.Errorf("%s is not listed in Reference-Captures.md", f)
		}
	}
}
