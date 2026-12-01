package main

import (
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
)

// docs/use-cases/INDEX.md lists every use case (P5.3):
//   - each row links a file that exists;
//   - each use-case file has exactly one row;
//   - the row's ID, name and status match the file's header.
func TestUseCaseIndex(t *testing.T) {
	root := filepath.Join("docs", "use-cases")
	index, err := os.ReadFile(filepath.Join(root, "INDEX.md"))
	if err != nil {
		t.Fatal(err)
	}
	// | UC-NN | Name | Module | Status | [text](path) |
	row := regexp.MustCompile(`(?m)^\| (UC-\d{2}) \| ([^|]+?) \| [^|]+ \| ([^|]+?) \| \[[^\]]+\]\(([^)]+)\) \|$`)
	rows := row.FindAllStringSubmatch(string(index), -1)
	if len(rows) == 0 {
		t.Fatal("no rows found in INDEX.md")
	}

	ids := map[string]bool{}
	linked := map[string]bool{}
	for _, m := range rows {
		id, name, status, link := m[1], m[2], m[3], m[4]
		if ids[id] {
			t.Errorf("%s: two INDEX rows", id)
		}
		ids[id] = true
		file := filepath.Clean(filepath.Join(root, filepath.FromSlash(link)))
		if linked[file] {
			t.Errorf("%s: %s is linked by two rows", id, link)
		}
		linked[file] = true
		text, err := os.ReadFile(file)
		if err != nil {
			t.Errorf("%s: link %s does not resolve: %v", id, link, err)
			continue
		}
		if want := "# " + id + ": " + name + "\n"; !strings.HasPrefix(string(text), want) {
			t.Errorf("%s: %s must start with %q", id, link, strings.TrimSpace(want))
		}
		if want := "**Status:** " + status + "\n"; !strings.Contains(string(text), want) {
			t.Errorf("%s: %s must hold %q", id, link, strings.TrimSpace(want))
		}
	}

	err = filepath.WalkDir(root, func(p string, d fs.DirEntry, err error) error {
		if err != nil || d.IsDir() || filepath.Ext(p) != ".md" || p == filepath.Join(root, "INDEX.md") {
			return err
		}
		if !linked[filepath.Clean(p)] {
			t.Errorf("%s has no INDEX.md row", p)
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
}
