package overlay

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
		t.Fatalf("AppDir %q, config.AppDir %q", AppDir, config.AppDir)
	}
}

func TestDefault(t *testing.T) {
	if d := Default(); d != (Settings{Enabled: false, Port: 4747, Host: "127.0.0.1"}) {
		t.Fatalf("Default %+v", d)
	}
}

func TestValid(t *testing.T) {
	for _, c := range []struct{ in, want Settings }{
		{Settings{Port: 1024, Host: "0.0.0.0"}, Settings{Port: 1024, Host: "0.0.0.0"}},
		{Settings{Port: 65535, Host: "::1"}, Settings{Port: 65535, Host: "::1"}},
		{Settings{Port: 1023, Host: "192.168.1.2"}, Settings{Port: DefaultPort, Host: "192.168.1.2"}},
		{Settings{Port: 65536, Host: "localhost"}, Settings{Port: DefaultPort, Host: DefaultHost}},
		{Settings{Port: 0, Host: ""}, Settings{Port: DefaultPort, Host: DefaultHost}},
		{Settings{Enabled: true, Port: 5000, Host: "example.com"}, Settings{Enabled: true, Port: 5000, Host: DefaultHost}},
	} {
		if got := c.in.Valid(); got != c.want {
			t.Errorf("%+v: got %+v, want %+v", c.in, got, c.want)
		}
	}
}

func TestPath(t *testing.T) {
	p, err := pathIn(func() (string, error) { return "/cfg", nil })
	if err != nil || p != filepath.Join("/cfg", "rulka_wails", "overlay.json") {
		t.Errorf("path %q, %v", p, err)
	}
	if _, err := pathIn(func() (string, error) { return "", errors.New("no home") }); err == nil {
		t.Error("no error without config dir")
	}
	if p, err := DefaultPath(); err == nil && filepath.Base(p) != FileName {
		t.Errorf("DefaultPath %q", p)
	}
}

func TestLoadMissing(t *testing.T) {
	s, err := Load(filepath.Join(t.TempDir(), "none.json"))
	if err != nil || s != Default() {
		t.Errorf("%+v, %v", s, err)
	}
}

func TestLoadBroken(t *testing.T) {
	p := filepath.Join(t.TempDir(), FileName)
	os.WriteFile(p, []byte("{"), 0o644)
	s, err := Load(p)
	if err == nil || s != Default() {
		t.Errorf("%+v, %v", s, err)
	}
}

func TestLoadUnreadable(t *testing.T) {
	s, err := Load(t.TempDir()) // a folder
	if err == nil || s != Default() {
		t.Errorf("%+v, %v", s, err)
	}
}

func TestLoadPartialAndBad(t *testing.T) {
	p := filepath.Join(t.TempDir(), FileName)
	os.WriteFile(p, []byte(`{"enabled": true, "port": 80, "host": "my.pc"}`), 0o644)
	s, err := Load(p)
	if err != nil || s != (Settings{Enabled: true, Port: DefaultPort, Host: DefaultHost}) {
		t.Errorf("%+v, %v", s, err)
	}
	os.WriteFile(p, []byte(`{"enabled": true}`), 0o644)
	if s, _ := Load(p); s != (Settings{Enabled: true, Port: DefaultPort, Host: DefaultHost}) {
		t.Errorf("partial %+v", s)
	}
}

func TestSaveLoad(t *testing.T) {
	p := filepath.Join(t.TempDir(), "sub", FileName)
	want := Settings{Enabled: true, Port: 5000, Host: "0.0.0.0"}
	if err := Save(p, want); err != nil {
		t.Fatal(err)
	}
	got, err := Load(p)
	if err != nil || got != want {
		t.Errorf("%+v, %v", got, err)
	}
	data, _ := os.ReadFile(p)
	if !strings.Contains(string(data), `"port": 5000`) || !strings.HasSuffix(string(data), "\n") {
		t.Errorf("file %q", data)
	}
	// Bad values are not written.
	if err := Save(p, Settings{Port: 1, Host: "x"}); err != nil {
		t.Fatal(err)
	}
	if got, _ := Load(p); got != Default() {
		t.Errorf("saved bad values: %+v", got)
	}
	left, _ := filepath.Glob(filepath.Join(filepath.Dir(p), "*.tmp"))
	if len(left) != 0 {
		t.Errorf("temp files left: %v", left)
	}
}

func TestSaveErrors(t *testing.T) {
	dir := t.TempDir()
	file := filepath.Join(dir, "file")
	os.WriteFile(file, nil, 0o644)
	if err := Save(filepath.Join(file, "x", FileName), Default()); err == nil {
		t.Error("no error for a file as folder")
	}
	target := filepath.Join(dir, FileName)
	if err := os.Mkdir(target, 0o755); err != nil {
		t.Fatal(err)
	}
	os.WriteFile(filepath.Join(target, "keep"), nil, 0o644)
	if err := Save(target, Default()); err == nil {
		t.Error("no error replacing a folder")
	}
}
