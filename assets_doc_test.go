package main

import (
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"testing"
)

// Every row of docs/wiki/Assets.md names a file that exists,
// and every file under frontend/src/assets is listed there.
func TestAssetsDocMatchesFiles(t *testing.T) {
	doc, err := os.ReadFile(filepath.Join("docs", "wiki", "Assets.md"))
	if err != nil {
		t.Fatal(err)
	}
	// Table rows start with the file path in backticks.
	row := regexp.MustCompile("(?m)^\\| `([a-z]+/[^`]+)` \\|")
	listed := map[string]bool{}
	for _, m := range row.FindAllStringSubmatch(string(doc), -1) {
		listed[m[1]] = true
	}
	if len(listed) == 0 {
		t.Fatal("no asset rows found in Assets.md")
	}

	root := filepath.Join("frontend", "src", "assets")
	onDisk := map[string]bool{}
	err = filepath.WalkDir(root, func(p string, d fs.DirEntry, err error) error {
		if err != nil || d.IsDir() {
			return err
		}
		rel, err := filepath.Rel(root, p)
		onDisk[filepath.ToSlash(rel)] = true
		return err
	})
	if err != nil {
		t.Fatal(err)
	}

	for _, f := range sorted(listed) {
		if !onDisk[f] {
			t.Errorf("Assets.md lists %s, but it is missing", f)
		}
	}
	for _, f := range sorted(onDisk) {
		if !listed[f] {
			t.Errorf("%s is not listed in Assets.md", f)
		}
	}
}

func sorted(m map[string]bool) []string {
	out := make([]string, 0, len(m))
	for k := range m {
		out = append(out, k)
	}
	sort.Strings(out)
	return out
}
