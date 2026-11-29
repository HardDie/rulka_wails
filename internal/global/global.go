// Package global keeps the app-wide settings that are not module settings.
//
// It mirrors the part of Rulka's GlobalConfig the port uses: the UI
// language. The file is global.json next to config.json; see
// docs/architecture/013-language-switch.md.
package global

import (
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"sync"
)

// AppDir is the folder under os.UserConfigDir that holds the app's files.
// It matches config.AppDir; a test checks it.
const AppDir = "rulka_wails"

// FileName is the file of the global settings.
const FileName = "global.json"

// Language is Rulka's Localization.Language: EN = 0, RU = 1.
type Language int

const (
	EN Language = 0
	RU Language = 1
)

// DefaultLanguage is Rulka's default (GlobalConfig.currentLanguage).
const DefaultLanguage = RU

// Code is the frontend's language code: "en" or "ru".
// Unknown values give the default's code.
func (l Language) Code() string {
	if l == EN {
		return "en"
	}
	return "ru"
}

// ParseLanguage maps a code from Code back to a Language.
func ParseLanguage(code string) (Language, error) {
	switch code {
	case "en":
		return EN, nil
	case "ru":
		return RU, nil
	}
	return DefaultLanguage, fmt.Errorf("unknown language %q", code)
}

// Config is the stored file. Keys are Rulka's GlobalConfig keys.
type Config struct {
	CurrentLanguage Language `json:"currentLanguage"`
}

// Default is Rulka's GlobalConfig default for the keys above.
func Default() Config {
	return Config{CurrentLanguage: DefaultLanguage}
}

// valid replaces unknown values with defaults.
func (c Config) valid() Config {
	if c.CurrentLanguage != EN && c.CurrentLanguage != RU {
		c.CurrentLanguage = DefaultLanguage
	}
	return c
}

// DefaultPath returns <UserConfigDir>/rulka_wails/global.json.
func DefaultPath() (string, error) {
	return pathIn(os.UserConfigDir)
}

func pathIn(userConfigDir func() (string, error)) (string, error) {
	dir, err := userConfigDir()
	if err != nil {
		return "", fmt.Errorf("config dir: %w", err)
	}
	return filepath.Join(dir, AppDir, FileName), nil
}

// Load reads the file at path.
// A missing file gives the defaults and no error.
// A broken file gives the defaults and the error, for the log.
// Fields left out keep their defaults; unknown values are replaced.
func Load(path string) (Config, error) {
	data, err := os.ReadFile(path)
	if errors.Is(err, fs.ErrNotExist) {
		return Default(), nil
	}
	if err != nil {
		return Default(), fmt.Errorf("read global config: %w", err)
	}
	c := Default()
	if err := json.Unmarshal(data, &c); err != nil {
		return Default(), fmt.Errorf("parse global config %s: %w", path, err)
	}
	return c.valid(), nil
}

// Save writes c to path, creating its folder.
// It writes a temp file and renames it.
func Save(path string, c Config) error {
	data, err := json.MarshalIndent(c.valid(), "", "  ")
	if err != nil {
		return err
	}
	dir := filepath.Dir(path)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return fmt.Errorf("create global config dir: %w", err)
	}
	tmp, err := os.CreateTemp(dir, FileName+".*.tmp")
	if err != nil {
		return fmt.Errorf("create temp global config: %w", err)
	}
	defer os.Remove(tmp.Name())
	if _, err := tmp.Write(append(data, '\n')); err != nil {
		tmp.Close()
		return fmt.Errorf("write global config: %w", err)
	}
	if err := tmp.Close(); err != nil {
		return fmt.Errorf("close global config: %w", err)
	}
	if err := os.Rename(tmp.Name(), path); err != nil {
		return fmt.Errorf("replace global config: %w", err)
	}
	return nil
}

// Store holds the global config in memory and saves it on every change.
// Rulka needs a Save click in its settings window; the port has no such
// window, so a change is saved at once.
type Store struct {
	mu   sync.Mutex
	path string
	cfg  Config
}

// Open loads path into a Store. Errors are Load's; the store still works.
func Open(path string) (*Store, error) {
	c, err := Load(path)
	return &Store{path: path, cfg: c}, err
}

// Language is the current UI language.
func (s *Store) Language() Language {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.cfg.CurrentLanguage
}

// SetLanguage changes the language and saves the file.
// The value stays changed in memory even if the save fails.
func (s *Store) SetLanguage(l Language) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.cfg.CurrentLanguage = l
	s.cfg = s.cfg.valid()
	return Save(s.path, s.cfg)
}
