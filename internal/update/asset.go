package update

import (
	"errors"
	"fmt"
)

// Kind is how the app sits on disk, and so how it is replaced.
type Kind int

const (
	// KindBinary is the Linux executable: replaced by one rename.
	KindBinary Kind = iota
	// KindExe is the Windows exe: the running file is renamed to .old first.
	KindExe
	// KindBundle is the macOS .app: the whole bundle is swapped.
	KindBundle
)

// Package is the release package of one platform (ADR 019 §3).
type Package struct {
	// Label is the "<os>-<arch>" part of the name.
	Label string
	// Ext is ".zip" or ".tar.gz".
	Ext string
	// Payload is the app inside the top folder.
	Payload string
	Kind    Kind
}

// SumsName is the checksum file of every release.
const SumsName = "SHA256SUMS"

// ErrNoPackage: no package is built for this OS and architecture.
var ErrNoPackage = errors.New("update: no package for this platform")

// PackageFor is the package that runs on goos/goarch.
// macOS has one universal package; Windows and Linux are amd64 only.
func PackageFor(goos, goarch string) (Package, error) {
	switch {
	case goos == "linux" && goarch == "amd64":
		return Package{"linux-amd64", ".tar.gz", "rulka", KindBinary}, nil
	case goos == "windows" && goarch == "amd64":
		return Package{"windows-amd64", ".zip", "Rulka.exe", KindExe}, nil
	case goos == "darwin" && (goarch == "amd64" || goarch == "arm64"):
		return Package{"macos-universal", ".zip", "Rulka.app", KindBundle}, nil
	}
	return Package{}, fmt.Errorf("%w: %s/%s", ErrNoPackage, goos, goarch)
}

// Dir is the top folder of the package: rulka-<ver>-<label>.
func (p Package) Dir(v Version) string {
	return "rulka-" + v.String() + "-" + p.Label
}

// Name is the asset name: rulka-<ver>-<label><ext>.
// v0.1.0 used rulka_wails-*; those names never match.
func (p Package) Name(v Version) string {
	return p.Dir(v) + p.Ext
}

// ErrNoAsset: the release lacks a file this platform needs.
var ErrNoAsset = errors.New("update: release has no such file")

// PickAsset is the asset called exactly name.
func PickAsset(assets []Asset, name string) (Asset, error) {
	for _, a := range assets {
		if a.Name == name {
			return a, nil
		}
	}
	return Asset{}, fmt.Errorf("%w: %s", ErrNoAsset, name)
}
