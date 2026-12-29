package update

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
)

// fakeGitHub serves releases/latest and the files of one release.
type fakeGitHub struct {
	srv   *httptest.Server
	tag   string
	files map[string][]byte
	calls atomic.Int32
	// status, if set, answers every request.
	status int
	// apiStatus, if set, answers only the API.
	apiStatus int
}

func newFakeGitHub(t *testing.T, tag string) *fakeGitHub {
	f := &fakeGitHub{tag: tag, files: map[string][]byte{}}
	f.srv = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		f.calls.Add(1)
		if f.status != 0 {
			w.WriteHeader(f.status)
			return
		}
		if r.Header.Get("User-Agent") != UserAgent {
			t.Errorf("User-Agent %q", r.Header.Get("User-Agent"))
		}
		const site = "/HardDie/rulka_wails/releases/"
		if r.URL.Path == site+"latest" {
			http.Redirect(w, r, site+"tag/"+f.tag, http.StatusFound)
			return
		}
		if r.URL.Path == site+"tag/"+f.tag {
			return
		}
		if r.URL.Path == "/repos/HardDie/rulka_wails/releases/latest" {
			if f.apiStatus != 0 {
				w.WriteHeader(f.apiStatus)
				return
			}
			rel := Release{Tag: f.tag, URL: "https://github.com/HardDie/rulka_wails/releases/tag/" + f.tag}
			for name, b := range f.files {
				rel.Assets = append(rel.Assets, Asset{Name: name, URL: f.srv.URL + "/dl/" + name, Size: int64(len(b))})
			}
			json.NewEncoder(w).Encode(rel)
			return
		}
		name := strings.TrimPrefix(r.URL.Path, "/dl/")
		name = strings.TrimPrefix(name, site+"download/"+f.tag+"/")
		b, ok := f.files[name]
		if !ok {
			http.NotFound(w, r)
			return
		}
		w.Write(b)
	}))
	t.Cleanup(f.srv.Close)
	return f
}

// publish adds the package of goos/goarch and a SHA256SUMS listing it.
func (f *fakeGitHub) publish(t *testing.T, goos, goarch, app string) Package {
	p, err := PackageFor(goos, goarch)
	if err != nil {
		t.Fatal(err)
	}
	v, _ := ParseVersion(f.tag)
	data := packageBytes(t, p, v, app)
	f.files[p.Name(v)] = data
	sum := sha256.Sum256(data)
	f.files[SumsName] = append(f.files[SumsName], []byte(hex.EncodeToString(sum[:])+"  "+p.Name(v)+"\n")...)
	return p
}

type rig struct {
	gh  *fakeGitHub
	u   *Updater
	in  Install
	dir string
	pkg Package
}

// newRig installs version 0.2.0 for goos and publishes 0.3.0.
func newRig(t *testing.T, goos string) *rig {
	gh := newFakeGitHub(t, "v0.3.0")
	p := gh.publish(t, goos, "amd64", "new")
	dir := t.TempDir()
	exe := installed(t, dir, p, "old")
	in, _ := Locate(exe, p.Kind)
	u := &Updater{
		Current: "0.2.0",
		GOOS:    goos,
		GOARCH:  "amd64",
		Exe:     exe,
		Client:  &Client{API: gh.srv.URL, Web: gh.srv.URL},
		TempDir: t.TempDir(),
	}
	return &rig{gh: gh, u: u, in: in, dir: dir, pkg: p}
}

func (r *rig) leftovers(t *testing.T) []string {
	entries, _ := os.ReadDir(r.dir)
	var out []string
	for _, e := range entries {
		if e.Name() != r.pkg.Payload {
			out = append(out, e.Name())
		}
	}
	return out
}

// Check, download with progress, verify, replace: each OS layout.
func TestUpdateFlow(t *testing.T) {
	for _, goos := range []string{"linux", "windows", "darwin"} {
		t.Run(goos, func(t *testing.T) {
			r := newRig(t, goos)
			ctx := context.Background()
			info, err := r.u.Check(ctx)
			if err != nil {
				t.Fatal(err)
			}
			want := Info{Current: "0.2.0", Latest: "0.3.0", Available: true,
				NotesURL: "https://github.com/HardDie/rulka_wails/releases/tag/v0.3.0"}
			if info != want {
				t.Errorf("info = %+v", info)
			}
			var last [2]int64
			calls := 0
			if err := r.u.Download(ctx, func(d, tot int64) { calls++; last = [2]int64{d, tot} }); err != nil {
				t.Fatal(err)
			}
			size := int64(len(r.gh.files[r.pkg.Name(Version{0, 3, 0})]))
			if calls < 2 || last != [2]int64{size, size} {
				t.Errorf("progress: %d calls, last %v, size %d", calls, last, size)
			}
			if appBody(t, r.in) != "old" {
				t.Error("download touched the app")
			}
			if tmp, _ := os.ReadDir(r.u.TempDir); len(tmp) != 0 {
				t.Errorf("archive left: %v", tmp)
			}
			path, err := r.u.Apply()
			if err != nil {
				t.Fatal(err)
			}
			if path != r.in.Path || appBody(t, r.in) != "new" {
				t.Errorf("Apply = %s, app %q", path, appBody(t, r.in))
			}
			if _, err := r.u.Apply(); !errors.Is(err, ErrNotStaged) {
				t.Errorf("second Apply: err = %v", err)
			}
			// The next start cleans up.
			if err := r.u.Cleanup(); err != nil {
				t.Fatal(err)
			}
			if l := r.leftovers(t); len(l) != 0 {
				t.Errorf("leftovers %v", l)
			}
		})
	}
}

// The API is rate limited: the site gives the tag, the links are built,
// and the package is still verified.
func TestUpdateFlowWithoutAPI(t *testing.T) {
	for _, goos := range []string{"linux", "windows", "darwin"} {
		t.Run(goos, func(t *testing.T) {
			r := newRig(t, goos)
			r.gh.apiStatus = http.StatusForbidden
			ctx := context.Background()
			info, err := r.u.Check(ctx)
			if err != nil {
				t.Fatal(err)
			}
			want := Info{Current: "0.2.0", Latest: "0.3.0", Available: true,
				NotesURL: r.gh.srv.URL + "/HardDie/rulka_wails/releases/tag/v0.3.0"}
			if info != want {
				t.Errorf("info = %+v", info)
			}
			if err := r.u.Download(ctx, nil); err != nil {
				t.Fatal(err)
			}
			if _, err := r.u.Apply(); err != nil {
				t.Fatal(err)
			}
			if appBody(t, r.in) != "new" {
				t.Error("app not replaced")
			}
		})
	}
}

func TestWithoutAPIErrors(t *testing.T) {
	ctx := context.Background()
	r := newRig(t, "linux")
	r.gh.apiStatus = http.StatusForbidden
	r.u.Current = "0.3.0"
	if info, err := r.u.Check(ctx); err != nil || info.Available || info.Latest != "0.3.0" {
		t.Errorf("not newer: %+v, %v", info, err)
	}

	r = newRig(t, "linux")
	r.gh.apiStatus = http.StatusForbidden
	r.gh.files[r.pkg.Name(Version{0, 3, 0})][10] ^= 0xff
	if err := downloadErr(t, r); !errors.Is(err, ErrChecksum) {
		t.Errorf("tampered: err = %v", err)
	}

	r = newRig(t, "linux")
	r.gh.apiStatus = http.StatusForbidden
	delete(r.gh.files, r.pkg.Name(Version{0, 3, 0}))
	if err := downloadErr(t, r); err == nil || !strings.Contains(err.Error(), "404") {
		t.Errorf("missing package: err = %v", err)
	}
}

// A working API never leads to the site; a cancelled check stops.
func TestCheckAsksSiteOnlyWhenNeeded(t *testing.T) {
	r := newRig(t, "linux")
	r.u.Check(context.Background())
	if n := r.gh.calls.Load(); n != 1 {
		t.Errorf("%d requests, want 1", n)
	}
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if _, err := r.u.Check(ctx); !errors.Is(err, context.Canceled) {
		t.Errorf("cancelled: err = %v", err)
	}
}

func TestCheckDev(t *testing.T) {
	r := newRig(t, "linux")
	for _, cur := range []string{"dev", ""} {
		r.u.Current = cur
		info, err := r.u.Check(context.Background())
		if err != nil || !info.Dev || info.Available || info.Current != cur {
			t.Errorf("%q: %+v, %v", cur, info, err)
		}
	}
	if r.gh.calls.Load() != 0 {
		t.Error("a dev build asked GitHub")
	}
}

func TestCheckNotNewer(t *testing.T) {
	for _, cur := range []string{"0.3.0", "v0.3.0", "0.4.0", "1.0.0"} {
		r := newRig(t, "linux")
		r.u.Current = cur
		info, err := r.u.Check(context.Background())
		if err != nil || info.Available || info.Latest != "0.3.0" {
			t.Errorf("%s: %+v, %v", cur, info, err)
		}
		if err := r.u.Download(context.Background(), nil); !errors.Is(err, ErrNotChecked) {
			t.Errorf("%s: Download err = %v", cur, err)
		}
	}
}

func TestCheckErrors(t *testing.T) {
	ctx := context.Background()
	r := newRig(t, "linux")
	r.gh.status = http.StatusForbidden
	if _, err := r.u.Check(ctx); err == nil || strings.Count(err.Error(), "403") != 2 {
		t.Errorf("403: err = %v", err)
	}

	r = newRig(t, "linux")
	r.gh.tag = "nightly"
	if _, err := r.u.Check(ctx); err == nil {
		t.Error("bad tag accepted")
	}

	// No package for this platform.
	r = newRig(t, "linux")
	r.u.GOARCH = "arm64"
	if _, err := r.u.Check(ctx); !errors.Is(err, ErrNoPackage) {
		t.Errorf("linux/arm64: err = %v", err)
	}

	// Only v0.1.0-style names: never picked.
	r = newRig(t, "linux")
	for name, b := range r.gh.files {
		if name != SumsName {
			delete(r.gh.files, name)
			r.gh.files[strings.Replace(name, "rulka-", "rulka_wails-", 1)] = b
		}
	}
	if _, err := r.u.Check(ctx); !errors.Is(err, ErrNoAsset) {
		t.Errorf("old names: err = %v", err)
	}

	r = newRig(t, "linux")
	delete(r.gh.files, SumsName)
	if _, err := r.u.Check(ctx); !errors.Is(err, ErrNoAsset) {
		t.Errorf("no sums: err = %v", err)
	}
}

// downloadErr checks, then downloads, and checks that the app and its
// folder are untouched.
func downloadErr(t *testing.T, r *rig) error {
	t.Helper()
	if _, err := r.u.Check(context.Background()); err != nil {
		t.Fatal(err)
	}
	err := r.u.Download(context.Background(), nil)
	if appBody(t, r.in) != "old" {
		t.Error("app changed")
	}
	if l := r.leftovers(t); len(l) != 0 {
		t.Errorf("leftovers %v", l)
	}
	if _, aerr := r.u.Apply(); !errors.Is(aerr, ErrNotStaged) {
		t.Errorf("Apply after failed download: %v", aerr)
	}
	return err
}

func TestDownloadErrors(t *testing.T) {
	name := func(r *rig) string { return r.pkg.Name(Version{0, 3, 0}) }

	r := newRig(t, "linux")
	r.gh.files[name(r)] = append([]byte{}, r.gh.files[name(r)]...)
	r.gh.files[name(r)][10] ^= 0xff
	if err := downloadErr(t, r); !errors.Is(err, ErrChecksum) {
		t.Errorf("tampered: err = %v", err)
	}

	r = newRig(t, "linux")
	r.gh.files[SumsName] = []byte(sumA + "  rulka-0.3.0-windows-amd64.zip\n")
	if err := downloadErr(t, r); !errors.Is(err, ErrNoAsset) {
		t.Errorf("no sum line: err = %v", err)
	}

	r = newRig(t, "linux")
	r.gh.files[SumsName] = []byte("garbage\n")
	if err := downloadErr(t, r); err == nil {
		t.Error("bad sums accepted")
	}

	r = newRig(t, "linux")
	r.u.MaxArchive = 10
	if err := downloadErr(t, r); !errors.Is(err, ErrTooLarge) {
		t.Errorf("too large: err = %v", err)
	}

	r = newRig(t, "darwin")
	r.u.Limits = Limits{Files: 2, Bytes: 1 << 20}
	if err := downloadErr(t, r); !errors.Is(err, ErrTooLarge) {
		t.Errorf("too many files: err = %v", err)
	}

	// A package whose top folder has the wrong name.
	for _, goos := range []string{"linux", "darwin"} {
		r = newRig(t, goos)
		wrong := packageBytes(t, r.pkg, Version{0, 2, 9}, "new")
		sum := sha256.Sum256(wrong)
		r.gh.files[name(r)] = wrong
		r.gh.files[SumsName] = []byte(hex.EncodeToString(sum[:]) + "  " + name(r) + "\n")
		if err := downloadErr(t, r); err == nil || !strings.Contains(err.Error(), "lacks") {
			t.Errorf("%s: wrong top folder: err = %v", goos, err)
		}
	}

	r = newRig(t, "linux")
	r.u.TempDir = filepath.Join(t.TempDir(), "missing")
	if err := downloadErr(t, r); err == nil {
		t.Error("missing temp dir accepted")
	}

	r = newRig(t, "linux")
	r.u.Check(context.Background())
	r.gh.status = http.StatusInternalServerError
	if err := r.u.Download(context.Background(), nil); err == nil {
		t.Error("server error accepted")
	}
}

func TestDownloadNotWritable(t *testing.T) {
	r := newRig(t, "linux")
	if _, err := r.u.Check(context.Background()); err != nil {
		t.Fatal(err)
	}
	readOnly(t, r.dir)
	if err := r.u.Download(context.Background(), nil); !errors.Is(err, ErrNotWritable) {
		t.Errorf("err = %v", err)
	}
	if r.gh.calls.Load() != 1 {
		t.Error("downloaded before checking the folder")
	}
}

func TestDownloadNotBundle(t *testing.T) {
	r := newRig(t, "darwin")
	r.u.Exe = filepath.Join(r.dir, "loose")
	writeFile(t, r.u.Exe, "x", 0o755)
	r.u.Check(context.Background())
	if err := r.u.Download(context.Background(), nil); !errors.Is(err, ErrNotBundle) {
		t.Errorf("err = %v", err)
	}
	if err := r.u.Cleanup(); !errors.Is(err, ErrNotBundle) {
		t.Errorf("Cleanup err = %v", err)
	}
	r.u.GOOS = "plan9"
	if err := r.u.Cleanup(); !errors.Is(err, ErrNoPackage) {
		t.Errorf("Cleanup plan9 err = %v", err)
	}
}

// A second download drops the first stage; Apply finds the exe gone.
func TestDownloadTwiceAndApplyErrors(t *testing.T) {
	r := newRig(t, "windows")
	ctx := context.Background()
	r.u.Check(ctx)
	if err := r.u.Download(ctx, nil); err != nil {
		t.Fatal(err)
	}
	if err := r.u.Download(ctx, nil); err != nil {
		t.Fatal(err)
	}
	if l := r.leftovers(t); len(l) != 1 || !strings.HasPrefix(l[0], StagePrefix) {
		t.Errorf("stages %v", l)
	}
	exe := r.u.Exe
	r.u.Exe = filepath.Join(r.dir, "gone.exe")
	if _, err := r.u.Apply(); err == nil {
		t.Error("Apply with a missing exe succeeded")
	}
	r.u.Exe = exe
	// The staged exe vanished: Replace fails, the old app stays.
	stage := filepath.Join(r.dir, r.leftovers(t)[0])
	os.RemoveAll(filepath.Join(stage, r.pkg.Dir(Version{0, 3, 0})))
	if _, err := r.u.Apply(); err == nil {
		t.Error("Apply without the staged exe succeeded")
	}
	if appBody(t, r.in) != "old" {
		t.Error("old app lost")
	}
}

func TestNilClient(t *testing.T) {
	u := &Updater{}
	if u.client() == nil {
		t.Error("nil client")
	}
}
