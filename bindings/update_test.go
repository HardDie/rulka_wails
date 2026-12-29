package bindings

import (
	"archive/tar"
	"bytes"
	"compress/gzip"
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
	"sync"
	"testing"
	"time"

	"github.com/wailsapp/wails/v2/pkg/runtime"

	"rulka_wails/internal/update"
)

// statusRuntime records UpdateStatusEvent payloads.
type statusRuntime struct {
	mu  sync.Mutex
	got []UpdateStatus
}

func (r *statusRuntime) EventsEmit(name string, data ...any) {
	if name != UpdateStatusEvent || len(data) != 1 {
		panic("unexpected event " + name)
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	r.got = append(r.got, data[0].(UpdateStatus))
}

func (r *statusRuntime) OpenDirectoryDialog(runtime.OpenDialogOptions) (string, error) {
	return "", nil
}
func (r *statusRuntime) OpenFileDialog(runtime.OpenDialogOptions) (string, error) { return "", nil }
func (r *statusRuntime) ClipboardSetText(string) error                            { return nil }

func (r *statusRuntime) states() []string {
	r.mu.Lock()
	defer r.mu.Unlock()
	var out []string
	for _, s := range r.got {
		if len(out) == 0 || out[len(out)-1] != s.State {
			out = append(out, s.State)
		}
	}
	return out
}

func (r *statusRuntime) all() []UpdateStatus {
	r.mu.Lock()
	defer r.mu.Unlock()
	return append([]UpdateStatus(nil), r.got...)
}

// fakeUpdater scripts the update.Updater results.
type fakeUpdater struct {
	info     update.Info
	checkErr error
	// download runs as Download; nil succeeds at once.
	download func(ctx context.Context, progress func(done, total int64)) error
	applyErr error
	checks   int
}

func (f *fakeUpdater) Check(context.Context) (update.Info, error) {
	f.checks++
	return f.info, f.checkErr
}

func (f *fakeUpdater) Download(ctx context.Context, progress func(done, total int64)) error {
	if f.download == nil {
		progress(0, 10)
		progress(10, 10)
		return nil
	}
	return f.download(ctx, progress)
}

func (f *fakeUpdater) Apply() (string, error) {
	return "/apps/Rulka.app", f.applyErr
}

type updateRig struct {
	u    *Update
	rt   *statusRuntime
	fake *fakeUpdater
	quit []string
}

func newUpdateRig(version string, f *fakeUpdater) *updateRig {
	r := &updateRig{rt: &statusRuntime{}, fake: f}
	r.u = NewUpdate(UpdateOptions{
		Version: version,
		Updater: f,
		Runtime: r.rt,
		Quit:    func(launch string) { r.quit = append(r.quit, launch) },
	})
	return r
}

// wait polls until the state is want.
func (r *updateRig) wait(t *testing.T, want string) UpdateStatus {
	t.Helper()
	deadline := time.Now().Add(5 * time.Second)
	for time.Now().Before(deadline) {
		if st := r.u.Status(); st.State == want {
			return st
		}
		time.Sleep(5 * time.Millisecond)
	}
	t.Fatalf("state %q, want %q", r.u.Status().State, want)
	return UpdateStatus{}
}

var available = update.Info{Current: "0.2.0", Latest: "0.3.0", Available: true, NotesURL: "https://x/r"}

func TestUpdateDev(t *testing.T) {
	for _, v := range []string{"dev", ""} {
		r := newUpdateRig(v, &fakeUpdater{})
		if r.u.Version() != v || r.u.Status().State != UpdateDev {
			t.Errorf("%q: %+v", v, r.u.Status())
		}
		st, err := r.u.Check()
		if err != nil || st.State != UpdateDev || r.fake.checks != 0 {
			t.Errorf("%q: Check = %+v, %v, %d checks", v, st, err, r.fake.checks)
		}
		if err := r.u.Download(); !errors.Is(err, ErrUpdateBusy) {
			t.Errorf("Download err = %v", err)
		}
		if err := r.u.Restart(); !errors.Is(err, ErrUpdateBusy) {
			t.Errorf("Restart err = %v", err)
		}
		if len(r.rt.all()) != 0 {
			t.Error("dev build sent events")
		}
	}
}

func TestUpdateFlowEvents(t *testing.T) {
	r := newUpdateRig("0.2.0", &fakeUpdater{info: available})
	if r.u.Version() != "0.2.0" || r.u.Status().State != UpdateIdle {
		t.Fatalf("start %+v", r.u.Status())
	}
	st, err := r.u.Check()
	if err != nil || st.State != UpdateAvailable || st.Latest != "0.3.0" || st.NotesURL != "https://x/r" {
		t.Fatalf("Check = %+v, %v", st, err)
	}
	if err := r.u.Download(); err != nil {
		t.Fatal(err)
	}
	st = r.wait(t, UpdateReady)
	if st.Done != 10 || st.Total != 10 {
		t.Errorf("ready %+v", st)
	}
	// Check with a download ready changes nothing.
	if st, _ := r.u.Check(); st.State != UpdateReady || r.fake.checks != 1 {
		t.Errorf("Check when ready: %+v", st)
	}
	if err := r.u.Download(); !errors.Is(err, ErrUpdateBusy) {
		t.Errorf("Download when ready: %v", err)
	}
	if err := r.u.Restart(); err != nil {
		t.Fatal(err)
	}
	if len(r.quit) != 1 || r.quit[0] != "/apps/Rulka.app" {
		t.Errorf("quit %v", r.quit)
	}
	want := []string{UpdateChecking, UpdateAvailable, UpdateDownloading, UpdateReady}
	if got := r.rt.states(); strings.Join(got, ",") != strings.Join(want, ",") {
		t.Errorf("states %v", got)
	}
}

func TestUpdateUpToDateAndErrors(t *testing.T) {
	f := &fakeUpdater{info: update.Info{Current: "0.3.0", Latest: "0.3.0"}}
	r := newUpdateRig("0.3.0", f)
	if st, err := r.u.Check(); err != nil || st.State != UpdateUpToDate {
		t.Errorf("up to date: %+v, %v", st, err)
	}
	if err := r.u.Download(); !errors.Is(err, ErrUpdateBusy) {
		t.Errorf("Download up to date: %v", err)
	}
	f.checkErr = errors.New("offline")
	st, err := r.u.Check()
	if err == nil || st.State != UpdateError || st.Error != "offline" {
		t.Errorf("check error: %+v, %v", st, err)
	}
	if err := r.u.Download(); !errors.Is(err, ErrUpdateBusy) {
		t.Errorf("Download after a failed check: %v", err)
	}
	// A new check clears the error.
	f.checkErr, f.info = nil, available
	if st, _ := r.u.Check(); st.State != UpdateAvailable || st.Error != "" {
		t.Errorf("recheck: %+v", st)
	}
}

func TestUpdateDownloadErrorAndRetry(t *testing.T) {
	f := &fakeUpdater{info: available, download: func(context.Context, func(int64, int64)) error {
		return update.ErrChecksum
	}}
	r := newUpdateRig("0.2.0", f)
	r.u.Check()
	r.u.Download()
	st := r.wait(t, UpdateError)
	if !strings.Contains(st.Error, "checksum") {
		t.Errorf("error %+v", st)
	}
	f.download = nil
	if err := r.u.Download(); err != nil {
		t.Fatalf("retry: %v", err)
	}
	r.wait(t, UpdateReady)
}

func TestUpdateCancel(t *testing.T) {
	started := make(chan struct{}, 2)
	f := &fakeUpdater{info: available, download: func(ctx context.Context, p func(int64, int64)) error {
		p(0, 100)
		p(5, 100)
		started <- struct{}{}
		<-ctx.Done()
		return ctx.Err()
	}}
	r := newUpdateRig("0.2.0", f)
	r.u.Check()
	r.u.Download()
	if err := r.u.Download(); !errors.Is(err, ErrUpdateBusy) {
		t.Errorf("second Download: %v", err)
	}
	if st, _ := r.u.Check(); st.State != UpdateDownloading {
		t.Errorf("Check while downloading: %+v", st)
	}
	<-started
	if st := r.u.Status(); st.Done != 5 || st.Total != 100 {
		t.Errorf("progress %+v", st)
	}
	r.u.Cancel()
	st := r.wait(t, UpdateAvailable)
	if st.Done != 0 || st.Error != "" {
		t.Errorf("after cancel %+v", st)
	}
	r.u.Cancel() // nothing running: no effect
	if err := r.u.Download(); err != nil {
		t.Errorf("download after cancel: %v", err)
	}
	<-started
	r.u.Cancel()
	r.wait(t, UpdateAvailable)
}

func TestUpdateProgressThrottle(t *testing.T) {
	now := time.Unix(0, 0)
	f := &fakeUpdater{info: available, download: func(_ context.Context, p func(int64, int64)) error {
		p(0, 1000) // first: sent
		for i := int64(1); i < 10; i++ {
			now = now.Add(20 * time.Millisecond)
			p(i*10, 1000) // sent every 100 ms
		}
		p(1000, 1000) // last: sent
		return nil
	}}
	r := newUpdateRig("0.2.0", f)
	r.u.o.Now = func() time.Time { return now }
	r.u.Check()
	r.u.Download()
	r.wait(t, UpdateReady)
	var done []int64
	for _, s := range r.rt.all() {
		if s.State == UpdateDownloading {
			done = append(done, s.Done)
		}
	}
	// Downloading (0, -1), first 0, then 50 (at 100 ms), then the last.
	want := []int64{0, 0, 50, 1000}
	if len(done) != len(want) {
		t.Fatalf("progress events %v", done)
	}
	for i := range want {
		if done[i] != want[i] {
			t.Errorf("progress events %v, want %v", done, want)
		}
	}
	// Progress outside a download is ignored.
	n := len(r.rt.all())
	r.u.progress(1, 2)
	if len(r.rt.all()) != n {
		t.Error("progress after the download sent an event")
	}
}

func TestUpdateRestartError(t *testing.T) {
	f := &fakeUpdater{info: available, applyErr: update.ErrNotWritable}
	r := newUpdateRig("0.2.0", f)
	if err := r.u.Restart(); !errors.Is(err, ErrUpdateBusy) {
		t.Errorf("Restart idle: %v", err)
	}
	r.u.Check()
	r.u.Download()
	r.wait(t, UpdateReady)
	if err := r.u.Restart(); !errors.Is(err, update.ErrNotWritable) {
		t.Errorf("Restart: %v", err)
	}
	if st := r.u.Status(); st.State != UpdateError || len(r.quit) != 0 {
		t.Errorf("after failed restart: %+v, quit %v", st, r.quit)
	}
	// The download can be repeated.
	f.applyErr = nil
	if err := r.u.Download(); err != nil {
		t.Fatal(err)
	}
	r.wait(t, UpdateReady)
}

// The binding on the real updater and a fake GitHub: check, download
// with progress events, restart swaps the Linux binary in a temp folder.
func TestUpdateRealUpdater(t *testing.T) {
	pkg := linuxPackage(t, "0.3.0", "new app")
	sum := sha256.Sum256(pkg)
	name := "rulka-0.3.0-linux-amd64.tar.gz"
	var srv *httptest.Server
	srv = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/repos/HardDie/rulka_wails/releases/latest":
			json.NewEncoder(w).Encode(update.Release{Tag: "v0.3.0", URL: "https://x/r", Assets: []update.Asset{
				{Name: "rulka_wails-0.3.0-linux-amd64.tar.gz", URL: srv.URL + "/old"},
				{Name: name, URL: srv.URL + "/pkg"},
				{Name: update.SumsName, URL: srv.URL + "/sums"},
			}})
		case "/pkg":
			w.Write(pkg)
		case "/sums":
			w.Write([]byte(hex.EncodeToString(sum[:]) + "  " + name + "\n"))
		default:
			http.NotFound(w, r)
		}
	}))
	defer srv.Close()
	dir := t.TempDir()
	exe := filepath.Join(dir, "rulka")
	if err := os.WriteFile(exe, []byte("old app"), 0o755); err != nil {
		t.Fatal(err)
	}
	r := &updateRig{rt: &statusRuntime{}}
	r.u = NewUpdate(UpdateOptions{
		Version: "0.2.0",
		Updater: &update.Updater{Current: "0.2.0", GOOS: "linux", GOARCH: "amd64", Exe: exe,
			Client: &update.Client{API: srv.URL, Web: srv.URL}, TempDir: t.TempDir()},
		Runtime: r.rt,
		Quit:    func(launch string) { r.quit = append(r.quit, launch) },
	})
	if st, err := r.u.Check(); err != nil || st.State != UpdateAvailable {
		t.Fatalf("Check %+v, %v", st, err)
	}
	r.u.Download()
	st := r.wait(t, UpdateReady)
	if st.Done != int64(len(pkg)) || st.Total != int64(len(pkg)) {
		t.Errorf("ready %+v, size %d", st, len(pkg))
	}
	if err := r.u.Restart(); err != nil {
		t.Fatal(err)
	}
	real, _ := filepath.EvalSymlinks(exe)
	if b, _ := os.ReadFile(exe); string(b) != "new app" || len(r.quit) != 1 || r.quit[0] != real {
		t.Errorf("app %q, quit %v", b, r.quit)
	}
}

func linuxPackage(t *testing.T, ver, body string) []byte {
	var b bytes.Buffer
	gz := gzip.NewWriter(&b)
	w := tar.NewWriter(gz)
	top := "rulka-" + ver + "-linux-amd64/"
	w.WriteHeader(&tar.Header{Name: top, Typeflag: tar.TypeDir, Mode: 0o755})
	for name, s := range map[string]string{"rulka": body, "LICENSE": "GPLv3", "NOTICE": "Amanwaf"} {
		if err := w.WriteHeader(&tar.Header{Name: top + name, Typeflag: tar.TypeReg, Mode: 0o755, Size: int64(len(s))}); err != nil {
			t.Fatal(err)
		}
		w.Write([]byte(s))
	}
	w.Close()
	gz.Close()
	return b.Bytes()
}
