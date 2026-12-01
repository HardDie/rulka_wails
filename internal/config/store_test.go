package config

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
)

func TestDefaultPath(t *testing.T) {
	p, err := DefaultPath()
	if err != nil {
		t.Skipf("no user config dir: %v", err)
	}
	if filepath.Base(p) != FileName || filepath.Base(filepath.Dir(p)) != AppDir {
		t.Errorf("DefaultPath = %s", p)
	}
}

// P8.2: the folder is named after the app; the old rulka_wails is not read.
func TestAppDirIsRulka(t *testing.T) {
	if AppDir != "Rulka" {
		t.Errorf("AppDir = %q, want Rulka", AppDir)
	}
}

func TestPathInError(t *testing.T) {
	_, err := pathIn(func() (string, error) { return "", errors.New("boom") })
	if err == nil {
		t.Fatal("want error")
	}
	p, err := pathIn(func() (string, error) { return "base", nil })
	if err != nil || p != filepath.Join("base", AppDir, FileName) {
		t.Errorf("pathIn = %s, %v", p, err)
	}
}

func TestDecodePartialUsesConstructor(t *testing.T) {
	c, err := Decode([]byte(`{"cellWidth": 900, "arrowConfig": {"pivot": 0.5}}`))
	if err != nil {
		t.Fatal(err)
	}
	if c.CellWidth != 900 || c.CellHeight != 200 || c.MoveSpeed != 800 {
		t.Errorf("top level = %v %v %v", c.CellWidth, c.CellHeight, c.MoveSpeed)
	}
	// Pivot and attach point are forced (ADR 017); the size keeps the
	// constructor's 0.4, as JsonUtility over a new RouletteConfig does.
	want := Default().ArrowConfig
	want.CellCoverage = Constructor().ArrowConfig.CellCoverage
	if c.ArrowConfig != want {
		t.Errorf("arrow = %+v", c.ArrowConfig)
	}
	// Default sprites and sounds are filled in.
	if len(c.CustomSprites) != 5 || len(c.CustomSounds) != 4 {
		t.Errorf("elements %d %d", len(c.CustomSprites), len(c.CustomSounds))
	}
}

func TestDecodeClamps(t *testing.T) {
	c, err := Decode([]byte(`{"cellWidth": 99999, "startRotation": 89.9, "allowDuplicates": 7}`))
	if err != nil {
		t.Fatal(err)
	}
	if c.CellWidth != 1600 || c.StartRotation != 90 || c.RandomMode != RandomOnScreen {
		t.Errorf("decoded = %v %v %v", c.CellWidth, c.StartRotation, c.RandomMode)
	}
}

func TestDecodeBroken(t *testing.T) {
	for _, s := range []string{`{`, `[]`, `{"cellWidth": "wide"}`, ``} {
		if _, err := Decode([]byte(s)); err == nil {
			t.Errorf("Decode(%q): want error", s)
		}
	}
}

func TestEncodeUsesRulkaKeys(t *testing.T) {
	data, err := Encode(Default())
	if err != nil {
		t.Fatal(err)
	}
	var m map[string]any
	if err := json.Unmarshal(data, &m); err != nil {
		t.Fatal(err)
	}
	for _, k := range []string{"cellWidth", "decceleration", "allowDuplicates", "arrowsPresence",
		"imageParameters", "fieldSize", "customSprites", "customSounds", "startRotation"} {
		if _, ok := m[k]; !ok {
			t.Errorf("missing key %s", k)
		}
	}
	ip := m["imageParameters"].(map[string]any)
	if _, ok := ip["filtation"]; !ok {
		t.Error("missing imageParameters.filtation")
	}
}

func TestRoundTrip(t *testing.T) {
	c := Default()
	c.CellWidth = 1234
	c.RandomMode = CycledRandomList
	c.CellMode = CellClosed
	c.StartRotation = 270
	c.ArrowsPresence = []bool{true, false}
	c.ImageParameters.Filtration = true
	c.CustomSounds[2].Volume = 0.25
	c.RecentTextName = "cats"

	data, err := Encode(c)
	if err != nil {
		t.Fatal(err)
	}
	got, err := Decode(data)
	if err != nil {
		t.Fatal(err)
	}
	assertApprox(t, got, c)
}

func TestSaveLoad(t *testing.T) {
	path := filepath.Join(t.TempDir(), "nested", "dir", FileName)
	c := Default()
	c.MoveSpeed = 3333
	c.CustomSounds[1].Volume = 0.5
	if err := Save(path, c); err != nil {
		t.Fatal(err)
	}
	got, err := Load(path)
	if err != nil {
		t.Fatal(err)
	}
	assertApprox(t, got, c)

	// Overwrite and leave no temp files behind.
	c.MoveSpeed = 4444
	if err := Save(path, c); err != nil {
		t.Fatal(err)
	}
	got, _ = Load(path)
	if got.MoveSpeed != 4444 {
		t.Errorf("MoveSpeed = %v", got.MoveSpeed)
	}
	entries, _ := os.ReadDir(filepath.Dir(path))
	if len(entries) != 1 {
		t.Errorf("dir has %d entries, want 1", len(entries))
	}
}

func TestSaveClamps(t *testing.T) {
	path := filepath.Join(t.TempDir(), FileName)
	c := Default()
	c.CellGap = -50
	if err := Save(path, c); err != nil {
		t.Fatal(err)
	}
	data, _ := os.ReadFile(path)
	if !strings.Contains(string(data), `"cellGap": 0`) {
		t.Errorf("file not clamped:\n%s", data)
	}
}

func TestLoadMissing(t *testing.T) {
	c, err := Load(filepath.Join(t.TempDir(), "none.json"))
	if err != nil {
		t.Fatal(err)
	}
	assertApprox(t, c, Default())
}

func TestLoadBroken(t *testing.T) {
	path := filepath.Join(t.TempDir(), FileName)
	if err := os.WriteFile(path, []byte("{not json"), 0o644); err != nil {
		t.Fatal(err)
	}
	c, err := Load(path)
	if err == nil {
		t.Fatal("want error")
	}
	assertApprox(t, c, Default())
}

func TestLoadUnreadable(t *testing.T) {
	// A directory in place of the file: ReadFile fails, not with ErrNotExist.
	path := t.TempDir()
	c, err := Load(path)
	if err == nil {
		t.Fatal("want error")
	}
	assertApprox(t, c, Default())
}

func TestSaveErrors(t *testing.T) {
	dir := t.TempDir()
	blocker := filepath.Join(dir, "file")
	if err := os.WriteFile(blocker, nil, 0o644); err != nil {
		t.Fatal(err)
	}
	// Parent is a regular file: MkdirAll fails.
	if err := Save(filepath.Join(blocker, "sub", FileName), Default()); err == nil {
		t.Error("want mkdir error")
	}
	// Target is a non-empty directory: rename fails.
	target := filepath.Join(dir, "target")
	if err := os.MkdirAll(filepath.Join(target, "x"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := Save(target, Default()); err == nil {
		t.Error("want rename error")
	}
	if runtime.GOOS != "windows" && os.Getuid() != 0 {
		ro := filepath.Join(dir, "ro")
		if err := os.Mkdir(ro, 0o555); err != nil {
			t.Fatal(err)
		}
		if err := Save(filepath.Join(ro, FileName), Default()); err == nil {
			t.Error("want temp file error")
		}
	}
}
