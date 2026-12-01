package update

import (
	"errors"
	"testing"
)

func TestPackageFor(t *testing.T) {
	v := Version{0, 2, 0}
	cases := []struct {
		goos, goarch, name, payload string
		kind                        Kind
	}{
		{"linux", "amd64", "rulka-0.2.0-linux-amd64.tar.gz", "rulka", KindBinary},
		{"windows", "amd64", "rulka-0.2.0-windows-amd64.zip", "Rulka.exe", KindExe},
		{"darwin", "amd64", "rulka-0.2.0-macos-universal.zip", "Rulka.app", KindBundle},
		{"darwin", "arm64", "rulka-0.2.0-macos-universal.zip", "Rulka.app", KindBundle},
	}
	for _, c := range cases {
		p, err := PackageFor(c.goos, c.goarch)
		if err != nil {
			t.Fatalf("%s/%s: %v", c.goos, c.goarch, err)
		}
		if p.Name(v) != c.name || p.Payload != c.payload || p.Kind != c.kind {
			t.Errorf("%s/%s = %+v, name %s", c.goos, c.goarch, p, p.Name(v))
		}
		if p.Dir(v)+p.Ext != c.name {
			t.Errorf("Dir %s", p.Dir(v))
		}
	}
	for _, c := range [][2]string{{"linux", "arm64"}, {"windows", "arm64"}, {"windows", "386"}, {"freebsd", "amd64"}, {"darwin", "386"}} {
		if _, err := PackageFor(c[0], c[1]); !errors.Is(err, ErrNoPackage) {
			t.Errorf("%v: err = %v", c, err)
		}
	}
}

func TestPickAsset(t *testing.T) {
	assets := []Asset{
		{Name: "rulka_wails-0.2.0-linux-amd64.tar.gz", URL: "old"},
		{Name: "rulka-0.2.0-linux-amd64.tar.gz.sig", URL: "sig"},
		{Name: "rulka-0.2.0-linux-amd64.tar.gz", URL: "new"},
		{Name: "SHA256SUMS", URL: "sums"},
	}
	a, err := PickAsset(assets, "rulka-0.2.0-linux-amd64.tar.gz")
	if err != nil || a.URL != "new" {
		t.Errorf("got %+v, %v", a, err)
	}
	// v0.1.0 names only: nothing is picked.
	old := []Asset{{Name: "rulka_wails-0.1.0-linux-amd64.tar.gz"}, {Name: "rulka_wails-0.1.0-macos-universal.zip"}}
	for _, n := range []string{"rulka-0.1.0-linux-amd64.tar.gz", "rulka-0.1.0-macos-universal.zip"} {
		if _, err := PickAsset(old, n); !errors.Is(err, ErrNoAsset) {
			t.Errorf("%s: err = %v", n, err)
		}
	}
	if _, err := PickAsset(nil, SumsName); !errors.Is(err, ErrNoAsset) {
		t.Errorf("empty: err = %v", err)
	}
}
