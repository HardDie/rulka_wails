// Package global keeps the app-wide settings that are not module settings.
//
// It mirrors the part of Rulka's GlobalConfig the port uses: the UI
// language. The file is global.json next to config.json; see
// docs/architecture/013-language-switch.md and 017-simple-settings.md.
// Unlike Rulka (default RU), the first start takes the OS language.
package global

import (
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
	"sync"
)

// AppDir is the folder under os.UserConfigDir that holds the app's files.
// It matches config.AppDir; a test checks it.
const AppDir = "Rulka"

// FileName is the file of the global settings.
const FileName = "global.json"

// Language is Rulka's Localization.Language: EN = 0, RU = 1.
type Language int

const (
	EN Language = 0
	RU Language = 1
)

// FromLocale maps an OS language tag to a UI language.
// Russian in any region ("ru", "ru-RU", "ru_UA.UTF-8") gives RU.
// Anything else, "" included, gives EN.
func FromLocale(tag string) Language {
	primary, _, _ := strings.Cut(tag, "-")
	primary, _, _ = strings.Cut(primary, "_")
	primary, _, _ = strings.Cut(primary, ".")
	if strings.EqualFold(strings.TrimSpace(primary), "ru") {
		return RU
	}
	return EN
}

// Code is the frontend's language code: "en" or "ru".
// Unknown values give "en".
func (l Language) Code() string {
	if l == RU {
		return "ru"
	}
	return "en"
}

// ParseLanguage maps a code from Code back to a Language.
func ParseLanguage(code string) (Language, error) {
	switch code {
	case "en":
		return EN, nil
	case "ru":
		return RU, nil
	}
	return EN, fmt.Errorf("unknown language %q", code)
}

// Config is the stored file. Keys are Rulka's GlobalConfig keys.
type Config struct {
	CurrentLanguage Language `json:"currentLanguage"`
}

// Default is the config when the file gives nothing.
// fallback is the language detected from the OS (FromLocale).
func Default(fallback Language) Config {
	return Config{CurrentLanguage: fallback}.valid(EN)
}

// valid replaces unknown values with fallback.
func (c Config) valid(fallback Language) Config {
	if c.CurrentLanguage != EN && c.CurrentLanguage != RU {
		c.CurrentLanguage = fallback
	}
	return c
}

// DefaultPath returns <UserConfigDir>/Rulka/global.json.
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

// Load reads the file at path; fallback is the OS language.
// A missing file gives Default(fallback) and no error.
// A broken file gives Default(fallback) and the error, for the log.
// Fields left out and unknown values become fallback.
func Load(path string, fallback Language) (Config, error) {
	c, _, err := load(path, fallback)
	return c, err
}

// load is Load that also tells whether the file exists.
func load(path string, fallback Language) (Config, bool, error) {
	def := Default(fallback)
	data, err := os.ReadFile(path)
	if errors.Is(err, fs.ErrNotExist) {
		return def, false, nil
	}
	if err != nil {
		return def, true, fmt.Errorf("read global config: %w", err)
	}
	c := def
	if err := json.Unmarshal(data, &c); err != nil {
		return def, true, fmt.Errorf("parse global config %s: %w", path, err)
	}
	return c.valid(def.CurrentLanguage), true, nil
}

// Save writes c to path, creating its folder.
// It writes a temp file and renames it.
func Save(path string, c Config) error {
	data, err := json.MarshalIndent(c.valid(EN), "", "  ")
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
	mu       sync.Mutex
	path     string
	fallback Language
	cfg      Config
}

// Open loads path into a Store; fallback is the OS language.
// First start (no file): the fallback is written at once, so a later
// change of the OS language does not change the app's.
// A broken file is not rewritten; the next SetLanguage replaces it.
// Errors are Load's or the first write's; the store still works.
func Open(path string, fallback Language) (*Store, error) {
	c, found, err := load(path, fallback)
	s := &Store{path: path, fallback: Default(fallback).CurrentLanguage, cfg: c}
	if !found && err == nil {
		if err := Save(path, c); err != nil {
			return s, fmt.Errorf("first start: %w", err)
		}
	}
	return s, err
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
	s.cfg = s.cfg.valid(s.fallback)
	return Save(s.path, s.cfg)
}
