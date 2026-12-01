package main

import (
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
)

// README.md links (P5.5):
//   - a relative link or image points to a file that exists in the repo;
//   - an external link uses https.
func TestReadmeLinks(t *testing.T) {
	text, err := readText("README.md")
	if err != nil {
		t.Fatal(err)
	}
	// [text](target) and ![alt](target); the target has no spaces.
	link := regexp.MustCompile(`\]\(([^)\s]+)\)`)
	links := link.FindAllStringSubmatch(string(text), -1)
	if len(links) == 0 {
		t.Fatal("no links found in README.md")
	}
	for _, m := range links {
		target := m[1]
		switch {
		case strings.HasPrefix(target, "https://"):
			continue
		case strings.Contains(target, "://"), strings.HasPrefix(target, "mailto:"):
			t.Errorf("%s: external links must use https", target)
			continue
		case strings.HasPrefix(target, "#"):
			continue
		}
		path, _, _ := strings.Cut(target, "#")
		if _, err := os.Stat(filepath.FromSlash(path)); err != nil {
			t.Errorf("%s: does not resolve: %v", target, err)
		}
	}
}
