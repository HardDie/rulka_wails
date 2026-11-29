package config

import (
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
)

// AppDir is the folder under os.UserConfigDir that holds the app's files.
const AppDir = "rulka_wails"

// FileName is the settings file inside AppDir.
const FileName = "config.json"

// DefaultPath returns <UserConfigDir>/rulka_wails/config.json.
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

// Decode parses JSON over the constructor defaults, then clamps.
// Fields the JSON leaves out keep the constructor values, as in Rulka.
func Decode(data []byte) (Config, error) {
	c := Constructor()
	if err := json.Unmarshal(data, &c); err != nil {
		return Config{}, err
	}
	return c.Clamp(), nil
}

// Encode returns the clamped config as indented JSON.
func Encode(c Config) ([]byte, error) {
	data, err := json.MarshalIndent(c.Clamp(), "", "  ")
	if err != nil {
		return nil, err
	}
	return append(data, '\n'), nil
}

// Load reads the config at path.
// A missing file gives the module defaults and no error.
// A broken file gives the module defaults and the error, so the caller can log it.
func Load(path string) (Config, error) {
	data, err := os.ReadFile(path)
	if errors.Is(err, fs.ErrNotExist) {
		return Default(), nil
	}
	if err != nil {
		return Default(), fmt.Errorf("read config: %w", err)
	}
	c, err := Decode(data)
	if err != nil {
		return Default(), fmt.Errorf("parse config %s: %w", path, err)
	}
	return c, nil
}

// Save writes the clamped config to path, creating its folder.
// It writes a temp file and renames it, so a crash never leaves half a file.
func Save(path string, c Config) error {
	data, err := Encode(c)
	if err != nil {
		return err
	}
	dir := filepath.Dir(path)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return fmt.Errorf("create config dir: %w", err)
	}
	tmp, err := os.CreateTemp(dir, FileName+".*.tmp")
	if err != nil {
		return fmt.Errorf("create temp config: %w", err)
	}
	defer os.Remove(tmp.Name())
	if _, err := tmp.Write(data); err != nil {
		tmp.Close()
		return fmt.Errorf("write config: %w", err)
	}
	if err := tmp.Close(); err != nil {
		return fmt.Errorf("close config: %w", err)
	}
	if err := os.Rename(tmp.Name(), path); err != nil {
		return fmt.Errorf("replace config: %w", err)
	}
	return nil
}
