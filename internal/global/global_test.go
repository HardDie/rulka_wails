package global

import (
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"rulka_wails/internal/config"
)

func TestAppDirMatchesConfig(t *testing.T) {
	if AppDir != config.AppDir {
		t.Errorf("AppDir = %q, config.AppDir = %q", AppDir, config.AppDir)
	}
}

func TestDefaultIsFallback(t *testing.T) {
	if RU != 1 || EN != 0 {
		t.Errorf("RU %d, EN %d", RU, EN)
	}
	for _, l := range []Language{EN, RU} {
		if Default(l).CurrentLanguage != l {
			t.Errorf("Default(%d) = %+v", l, Default(l))
		}
	}
	if Default(Language(7)).CurrentLanguage != EN {
		t.Error("unknown fallback should give EN")
	}
}

func TestFromLocale(t *testing.T) {
	cases := map[string]Language{
		"ru":          RU,
		"RU":          RU,
		"ru-RU":       RU,
		"ru-UA":       RU,
		"ru_RU.UTF-8": RU,
		"ru_RU":       RU,
		"ru.UTF-8":    RU,
		"en-US":       EN,
		"en_GB.UTF-8": EN,
		"uk-UA":       EN,
		"be-BY":       EN,
		"rue":         EN,
		"":            EN,
		"C":           EN,
		"POSIX":       EN,
	}
	for tag, want := range cases {
		if got := FromLocale(tag); got != want {
			t.Errorf("FromLocale(%q) = %d, want %d", tag, got, want)
		}
	}
}

func TestCodes(t *testing.T) {
	for _, l := range []Language{EN, RU} {
		got, err := ParseLanguage(l.Code())
		if err != nil || got != l {
			t.Errorf("round trip %d: %d, %v", l, got, err)
		}
	}
	if Language(7).Code() != "en" {
		t.Error("unknown language should give en")
	}
	if l, err := ParseLanguage("de"); err == nil || l != EN {
		t.Errorf("ParseLanguage(de) = %d, %v", l, err)
	}
}

func TestPaths(t *testing.T) {
	p, err := pathIn(func() (string, error) { return "base", nil })
	if err != nil || p != filepath.Join("base", AppDir, FileName) {
		t.Errorf("pathIn = %q, %v", p, err)
	}
	if _, err := pathIn(func() (string, error) { return "", errors.New("no home") }); err == nil {
		t.Error("want error")
	}
	if p, err := DefaultPath(); err == nil && filepath.Base(p) != FileName {
		t.Errorf("DefaultPath = %q", p)
	}
}

func TestLoadMissingFile(t *testing.T) {
	for _, l := range []Language{EN, RU} {
		c, err := Load(filepath.Join(t.TempDir(), "none.json"), l)
		if err != nil || c != Default(l) {
			t.Errorf("Load = %+v, %v", c, err)
		}
	}
}

func write(t *testing.T, body string) string {
	t.Helper()
	p := filepath.Join(t.TempDir(), FileName)
	if err := os.WriteFile(p, []byte(body), 0o644); err != nil {
		t.Fatal(err)
	}
	return p
}

func TestLoadValues(t *testing.T) {
	// The stored value wins; unknown or missing values take the fallback.
	cases := map[string][2]Language{
		`{"currentLanguage": 0}`: {EN, EN},
		`{"currentLanguage": 1}`: {RU, RU},
		`{"currentLanguage": 5}`: {EN, RU},
		`{"other": true}`:        {EN, RU},
	}
	for body, want := range cases {
		for i, fallback := range []Language{EN, RU} {
			c, err := Load(write(t, body), fallback)
			if err != nil || c.CurrentLanguage != want[i] {
				t.Errorf("%s, fallback %d: %+v, %v", body, fallback, c, err)
			}
		}
	}
}

func TestLoadBrokenFile(t *testing.T) {
	for _, l := range []Language{EN, RU} {
		c, err := Load(write(t, "{"), l)
		if err == nil || c != Default(l) {
			t.Errorf("Load = %+v, %v", c, err)
		}
	}
	// A directory cannot be read as a file.
	if _, err := Load(t.TempDir(), EN); err == nil {
		t.Error("want read error")
	}
}

func TestSaveAndLoad(t *testing.T) {
	p := filepath.Join(t.TempDir(), "sub", FileName)
	if err := Save(p, Config{CurrentLanguage: EN}); err != nil {
		t.Fatal(err)
	}
	data, _ := os.ReadFile(p)
	if !strings.Contains(string(data), `"currentLanguage": 0`) {
		t.Errorf("file = %s", data)
	}
	c, err := Load(p, RU)
	if err != nil || c.CurrentLanguage != EN {
		t.Errorf("Load = %+v, %v", c, err)
	}
}

func TestSaveErrors(t *testing.T) {
	// The parent "folder" is a file.
	f := write(t, "x")
	if err := Save(filepath.Join(f, FileName), Default(EN)); err == nil {
		t.Error("want mkdir error")
	}
	// The target is a non-empty directory: rename fails.
	dir := filepath.Join(t.TempDir(), FileName)
	if err := os.MkdirAll(filepath.Join(dir, "x"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := Save(dir, Default(EN)); err == nil {
		t.Error("want rename error")
	}
}

func TestStore(t *testing.T) {
	p := filepath.Join(t.TempDir(), FileName)
	s, err := Open(p, RU)
	if err != nil || s.Language() != RU {
		t.Fatalf("Open = %d, %v", s.Language(), err)
	}
	if err := s.SetLanguage(EN); err != nil || s.Language() != EN {
		t.Fatalf("SetLanguage = %d, %v", s.Language(), err)
	}
	again, err := Open(p, RU)
	if err != nil || again.Language() != EN {
		t.Errorf("reopen = %d, %v", again.Language(), err)
	}
	if err := s.SetLanguage(Language(9)); err != nil || s.Language() != RU {
		t.Errorf("unknown language = %d, %v", s.Language(), err)
	}
}

// First start: the OS language is written at once and kept later,
// even when the OS language changes.
func TestStoreFirstStart(t *testing.T) {
	for _, l := range []Language{EN, RU} {
		p := filepath.Join(t.TempDir(), "sub", FileName)
		s, err := Open(p, l)
		if err != nil || s.Language() != l {
			t.Fatalf("Open = %d, %v", s.Language(), err)
		}
		if c, err := Load(p, 1-l); err != nil || c.CurrentLanguage != l {
			t.Errorf("file = %+v, %v", c, err)
		}
		again, err := Open(p, 1-l)
		if err != nil || again.Language() != l {
			t.Errorf("second start = %d, %v", again.Language(), err)
		}
	}
}

// An existing file is not rewritten on start.
func TestStoreKeepsFile(t *testing.T) {
	p := write(t, `{"currentLanguage": 1}`)
	s, err := Open(p, EN)
	if err != nil || s.Language() != RU {
		t.Fatalf("Open = %d, %v", s.Language(), err)
	}
	if data, _ := os.ReadFile(p); string(data) != `{"currentLanguage": 1}` {
		t.Errorf("file rewritten: %s", data)
	}
}

func TestStoreFirstStartWriteFails(t *testing.T) {
	f := write(t, "x")
	s, err := Open(filepath.Join(f, FileName), RU)
	if err == nil || s == nil || s.Language() != RU {
		t.Errorf("Open = %v, %v", s, err)
	}
}

// A broken file takes the OS language and stays until the next save.
func TestStoreBrokenFile(t *testing.T) {
	for _, l := range []Language{EN, RU} {
		p := write(t, "nope")
		s, err := Open(p, l)
		if err == nil || s == nil || s.Language() != l {
			t.Errorf("Open broken = %v, %v", s, err)
		}
		if data, _ := os.ReadFile(p); string(data) != "nope" {
			t.Errorf("broken file rewritten: %s", data)
		}
	}
}

func TestStoreSaveFails(t *testing.T) {
	f := write(t, "x")
	s, _ := Open(filepath.Join(f, FileName), RU)
	if err := s.SetLanguage(EN); err == nil {
		t.Error("want save error")
	}
	if s.Language() != EN {
		t.Error("value should change in memory")
	}
}
