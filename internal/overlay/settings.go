package overlay

import (
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"net"
	"os"
	"path/filepath"
)

// AppDir is the folder under os.UserConfigDir that holds the app's files.
// It matches config.AppDir; a test checks it.
const AppDir = "rulka_wails"

// FileName is the file of the overlay settings (ADR 015 §4).
const FileName = "overlay.json"

// Defaults and limits of the settings file.
const (
	DefaultPort = 4747
	DefaultHost = "127.0.0.1"
	PortMin     = 1024
	PortMax     = 65535
)

// Settings is the stored file overlay.json.
type Settings struct {
	Enabled bool   `json:"enabled"`
	Port    int    `json:"port"`
	Host    string `json:"host"`
}

// Default is the server off, on 127.0.0.1:4747.
func Default() Settings {
	return Settings{Enabled: false, Port: DefaultPort, Host: DefaultHost}
}

// ValidPort reports whether p is in PortMin..PortMax.
func ValidPort(p int) bool { return p >= PortMin && p <= PortMax }

// ValidHost reports whether h is an IP literal.
func ValidHost(h string) bool { return net.ParseIP(h) != nil }

// Valid replaces a bad port or host with its default.
func (s Settings) Valid() Settings {
	if !ValidPort(s.Port) {
		s.Port = DefaultPort
	}
	if !ValidHost(s.Host) {
		s.Host = DefaultHost
	}
	return s
}

// DefaultPath returns <UserConfigDir>/rulka_wails/overlay.json.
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
// Fields left out keep their defaults; bad values are replaced.
func Load(path string) (Settings, error) {
	data, err := os.ReadFile(path)
	if errors.Is(err, fs.ErrNotExist) {
		return Default(), nil
	}
	if err != nil {
		return Default(), fmt.Errorf("read overlay settings: %w", err)
	}
	s := Default()
	if err := json.Unmarshal(data, &s); err != nil {
		return Default(), fmt.Errorf("parse overlay settings %s: %w", path, err)
	}
	return s.Valid(), nil
}

// Save writes s to path, creating its folder.
// It writes a temp file and renames it.
func Save(path string, s Settings) error {
	data, err := json.MarshalIndent(s.Valid(), "", "  ")
	if err != nil {
		return err
	}
	dir := filepath.Dir(path)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return fmt.Errorf("create overlay settings dir: %w", err)
	}
	tmp, err := os.CreateTemp(dir, FileName+".*.tmp")
	if err != nil {
		return fmt.Errorf("create temp overlay settings: %w", err)
	}
	defer os.Remove(tmp.Name())
	if _, err := tmp.Write(append(data, '\n')); err != nil {
		tmp.Close()
		return fmt.Errorf("write overlay settings: %w", err)
	}
	if err := tmp.Close(); err != nil {
		return fmt.Errorf("close overlay settings: %w", err)
	}
	if err := os.Rename(tmp.Name(), path); err != nil {
		return fmt.Errorf("replace overlay settings: %w", err)
	}
	return nil
}
