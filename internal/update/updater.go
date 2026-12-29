package update

import (
	"context"
	"crypto/sha256"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
)

// DefaultMaxArchive bounds a package download.
const DefaultMaxArchive = 512 << 20

// Info is the result of Check.
type Info struct {
	// Current is this app's version, as stamped ("dev" in other builds).
	Current string `json:"current"`
	// Latest is the newest release, "X.Y.Z"; empty for a dev build.
	Latest string `json:"latest"`
	// Available: Latest is newer than Current.
	Available bool `json:"available"`
	// NotesURL is the release page.
	NotesURL string `json:"notesUrl"`
	// Dev: Current is not a release; nothing was asked.
	Dev bool `json:"dev"`
}

// ErrNotChecked: Download before a Check that found an update.
var ErrNotChecked = errors.New("update: no update to download; check first")

// ErrNotStaged: Apply before a finished Download.
var ErrNotStaged = errors.New("update: nothing downloaded")

// Updater runs check, download and apply for one install.
// Its methods are not safe for concurrent use; the binding serializes them.
type Updater struct {
	// Current is the running version (main.AppVersion).
	Current string
	// GOOS and GOARCH pick the package.
	GOOS, GOARCH string
	// Exe is the running executable (os.Executable).
	Exe string
	// Client talks to GitHub.
	Client *Client
	// TempDir receives the archive; "" is os.TempDir().
	TempDir string
	// Limits bound the unpacking; zero is DefaultLimits.
	Limits Limits
	// MaxArchive bounds the download; zero is DefaultMaxArchive.
	MaxArchive int64

	pkg    Package
	latest Version
	asset  Asset
	sums   Asset
	stage  string
	staged string
}

// Check asks GitHub for the latest release: the API first, and if that
// fails for any reason, the site, with file links built from the tag.
// A dev build asks nothing and reports Dev.
// An available update without a package for this platform is an error.
func (u *Updater) Check(ctx context.Context) (Info, error) {
	info := Info{Current: u.Current}
	cur, err := ParseVersion(u.Current)
	if err != nil {
		info.Dev = true
		return info, nil
	}
	u.asset = Asset{}
	rel, err := u.client().Latest(ctx)
	web := err != nil
	if web {
		if ctx.Err() != nil {
			return info, err
		}
		var werr error
		if rel, werr = u.client().LatestWeb(ctx); werr != nil {
			return info, fmt.Errorf("%w; %w", err, werr)
		}
	}
	latest, err := ParseVersion(rel.Tag)
	if err != nil {
		return info, fmt.Errorf("update: latest release tag: %w", err)
	}
	info.Latest = latest.String()
	info.NotesURL = rel.URL
	if latest.Compare(cur) <= 0 {
		return info, nil
	}
	pkg, err := PackageFor(u.GOOS, u.GOARCH)
	if err != nil {
		return info, err
	}
	if web {
		rel.Assets = []Asset{rel.WebAsset(pkg.Name(latest)), rel.WebAsset(SumsName)}
	}
	asset, err := PickAsset(rel.Assets, pkg.Name(latest))
	if err != nil {
		return info, err
	}
	sums, err := PickAsset(rel.Assets, SumsName)
	if err != nil {
		return info, err
	}
	u.pkg, u.latest, u.asset, u.sums = pkg, latest, asset, sums
	info.Available = true
	return info, nil
}

// Download fetches the package found by Check, verifies it against
// SHA256SUMS and unpacks it into a stage folder next to the app.
// progress gets archive bytes done and total (-1 if unknown).
func (u *Updater) Download(ctx context.Context, progress func(done, total int64)) error {
	if u.asset.Name == "" {
		return ErrNotChecked
	}
	in, err := Locate(u.Exe, u.pkg.Kind)
	if err != nil {
		return err
	}
	if err := in.CheckWritable(); err != nil {
		return err
	}
	u.discard()
	raw, err := u.client().Fetch(ctx, u.sums.URL, 1<<20)
	if err != nil {
		return err
	}
	sums, err := ParseSums(raw)
	if err != nil {
		return err
	}
	want, err := SumFor(sums, u.asset.Name)
	if err != nil {
		return err
	}
	f, err := os.CreateTemp(u.TempDir, "rulka-update-*"+u.pkg.Ext)
	if err != nil {
		return err
	}
	archive := f.Name()
	defer os.Remove(archive)
	h := sha256.New()
	_, err = u.client().Download(ctx, u.asset.URL, io.MultiWriter(f, h), or(u.MaxArchive, DefaultMaxArchive), progress)
	if cerr := f.Close(); err == nil {
		err = cerr
	}
	if err != nil {
		return err
	}
	if err := Verify(h.Sum(nil), want); err != nil {
		return err
	}
	stage, err := in.Stage()
	if err != nil {
		return err
	}
	staged, err := u.unpack(archive, stage)
	if err != nil {
		os.RemoveAll(stage)
		return err
	}
	u.stage, u.staged = stage, staged
	return nil
}

func (u *Updater) unpack(archive, stage string) (string, error) {
	lim := u.Limits
	if lim == (Limits{}) {
		lim = DefaultLimits
	}
	if err := Extract(archive, u.pkg.Ext, stage, lim); err != nil {
		return "", err
	}
	staged := filepath.Join(stage, u.pkg.Dir(u.latest), u.pkg.Payload)
	check := staged
	if u.pkg.Kind == KindBundle {
		check = filepath.Join(staged, "Contents", "Info.plist")
	}
	st, err := os.Lstat(check)
	if err != nil || !st.Mode().IsRegular() {
		return "", fmt.Errorf("update: package lacks %s", filepath.Join(u.pkg.Dir(u.latest), u.pkg.Payload))
	}
	return staged, nil
}

func (u *Updater) client() *Client {
	if u.Client == nil {
		return &Client{}
	}
	return u.Client
}

// discard drops a staged download.
func (u *Updater) discard() {
	if u.stage != "" {
		os.RemoveAll(u.stage)
	}
	u.stage, u.staged = "", ""
}

// Apply swaps the staged app in (Replace) and returns what to start:
// the exe, the binary or the .app bundle.
func (u *Updater) Apply() (string, error) {
	if u.staged == "" {
		return "", ErrNotStaged
	}
	in, err := Locate(u.Exe, u.pkg.Kind)
	if err != nil {
		return "", err
	}
	if err := Replace(in, u.staged); err != nil {
		return "", err
	}
	u.discard()
	u.asset = Asset{}
	return in.Path, nil
}

// Cleanup removes what an earlier update left next to this install.
func (u *Updater) Cleanup() error {
	pkg, err := PackageFor(u.GOOS, u.GOARCH)
	if err != nil {
		return err
	}
	in, err := Locate(u.Exe, pkg.Kind)
	if err != nil {
		return err
	}
	return Cleanup(in)
}
