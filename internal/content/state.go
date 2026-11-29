package content

import (
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
)

// AppDir is the folder under os.UserConfigDir that holds the app's files.
// It matches config.AppDir; see docs/architecture/004-last-folder-storage.md.
const AppDir = "rulka_wails"

// StateFile is the file that remembers the last folder.
const StateFile = "content.json"

// State is what the content library keeps between runs.
type State struct {
	LastFolder string `json:"lastFolder"`
}

// DefaultStatePath returns <UserConfigDir>/rulka_wails/content.json.
func DefaultStatePath() (string, error) {
	return statePathIn(os.UserConfigDir)
}

func statePathIn(userConfigDir func() (string, error)) (string, error) {
	dir, err := userConfigDir()
	if err != nil {
		return "", fmt.Errorf("config dir: %w", err)
	}
	return filepath.Join(dir, AppDir, StateFile), nil
}

// LoadState reads the state at path.
// A missing file gives an empty state and no error.
// A broken file gives an empty state and the error, for the log.
func LoadState(path string) (State, error) {
	data, err := os.ReadFile(path)
	if errors.Is(err, fs.ErrNotExist) {
		return State{}, nil
	}
	if err != nil {
		return State{}, fmt.Errorf("read content state: %w", err)
	}
	var s State
	if err := json.Unmarshal(data, &s); err != nil {
		return State{}, fmt.Errorf("parse content state %s: %w", path, err)
	}
	return s, nil
}

// SaveState writes the state to path, creating its folder.
// It writes a temp file and renames it.
func SaveState(path string, s State) error {
	data, err := json.MarshalIndent(s, "", "  ")
	if err != nil {
		return err
	}
	dir := filepath.Dir(path)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return fmt.Errorf("create content state dir: %w", err)
	}
	tmp, err := os.CreateTemp(dir, StateFile+".*.tmp")
	if err != nil {
		return fmt.Errorf("create temp content state: %w", err)
	}
	defer os.Remove(tmp.Name())
	if _, err := tmp.Write(append(data, '\n')); err != nil {
		tmp.Close()
		return fmt.Errorf("write content state: %w", err)
	}
	if err := tmp.Close(); err != nil {
		return fmt.Errorf("close content state: %w", err)
	}
	if err := os.Rename(tmp.Name(), path); err != nil {
		return fmt.Errorf("replace content state: %w", err)
	}
	return nil
}

// State returns the library's state for SaveState.
func (l *Library) State() State {
	return State{LastFolder: l.lastFolder}
}
