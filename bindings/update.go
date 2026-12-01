package bindings

import (
	"context"
	"errors"
	"sync"
	"time"

	"rulka_wails/internal/update"
)

// UpdateStatusEvent carries every UpdateStatus to the window (ADR 021).
// frontend/e2e/wails-mock.ts has the same name.
const UpdateStatusEvent = "update:status"

// Update states. Go owns them; the update panel (P8.5) renders them.
const (
	UpdateIdle        = "idle"
	UpdateChecking    = "checking"
	UpdateUpToDate    = "upToDate"
	UpdateAvailable   = "available"
	UpdateDownloading = "downloading"
	UpdateReady       = "ready"
	UpdateError       = "error"
	UpdateDev         = "dev"
)

// UpdateProgressEvery is the most often a download sends its progress.
const UpdateProgressEvery = 100 * time.Millisecond

// ErrUpdateBusy: the call does not fit the current state.
var ErrUpdateBusy = errors.New("update: not now")

// UpdateStatus is the whole updater state, sent with every change.
type UpdateStatus struct {
	State   string `json:"state"`
	Current string `json:"current"`
	// Latest is the newest release, once checked.
	Latest string `json:"latest"`
	// NotesURL is the release page of Latest.
	NotesURL string `json:"notesUrl"`
	// Done and Total are archive bytes while downloading; Total is -1
	// when unknown.
	Done  int64 `json:"done"`
	Total int64 `json:"total"`
	// Error is the last failure, in the error state.
	Error string `json:"error"`
}

// Updater is what the binding drives; *update.Updater in the app.
type Updater interface {
	Check(ctx context.Context) (update.Info, error)
	Download(ctx context.Context, progress func(done, total int64)) error
	Apply() (string, error)
}

// UpdateOptions wire the Update binding.
type UpdateOptions struct {
	// Version is main.AppVersion.
	Version string
	Updater Updater
	Runtime Runtime
	// Quit closes the app; the app then starts launch (the new app)
	// after its shutdown, so the OBS port is free for it.
	Quit func(launch string)
	// Now is the clock for the progress throttle; nil is time.Now.
	Now func() time.Time
}

// Update is the Wails binding of the self-updater (P8.4, ADR 021).
// Check and Download change the state; every change goes out as
// UpdateStatusEvent. Download runs in the background.
type Update struct {
	o UpdateOptions

	mu       sync.Mutex
	st       UpdateStatus
	canFetch bool
	cancel   context.CancelFunc
	sent     time.Time
}

// NewUpdate starts in the dev state for a dev build, else idle.
func NewUpdate(o UpdateOptions) *Update {
	if o.Now == nil {
		o.Now = time.Now
	}
	st := UpdateStatus{State: UpdateIdle, Current: o.Version}
	if !update.IsRelease(o.Version) {
		st.State = UpdateDev
	}
	return &Update{o: o, st: st}
}

// Version is the running version: "X.Y.Z", or "dev".
func (u *Update) Version() string { return u.o.Version }

// Status is the current state.
func (u *Update) Status() UpdateStatus {
	u.mu.Lock()
	defer u.mu.Unlock()
	return u.st
}

// set changes the state and sends it; u.mu is held.
func (u *Update) set(f func(*UpdateStatus)) UpdateStatus {
	f(&u.st)
	st := u.st
	u.o.Runtime.EventsEmit(UpdateStatusEvent, st)
	return st
}

// Check asks GitHub for the latest release. A dev build asks nothing.
// During a download, or with one ready, it returns the state unchanged.
func (u *Update) Check() (UpdateStatus, error) {
	u.mu.Lock()
	switch u.st.State {
	case UpdateDev, UpdateDownloading, UpdateReady, UpdateChecking:
		defer u.mu.Unlock()
		return u.st, nil
	}
	u.set(func(s *UpdateStatus) { s.State, s.Error, s.Done, s.Total = UpdateChecking, "", 0, 0 })
	u.mu.Unlock()

	info, err := u.o.Updater.Check(context.Background())

	u.mu.Lock()
	defer u.mu.Unlock()
	u.canFetch = err == nil && info.Available
	st := u.set(func(s *UpdateStatus) {
		s.Latest, s.NotesURL = info.Latest, info.NotesURL
		switch {
		case err != nil:
			s.State, s.Error = UpdateError, err.Error()
		case info.Available:
			s.State = UpdateAvailable
		default:
			s.State = UpdateUpToDate
		}
	})
	return st, err
}

// Download starts fetching the update found by Check and returns.
// Progress, then ready or error, arrive as UpdateStatusEvent.
func (u *Update) Download() error {
	u.mu.Lock()
	defer u.mu.Unlock()
	if !u.canFetch || (u.st.State != UpdateAvailable && u.st.State != UpdateError) {
		return ErrUpdateBusy
	}
	ctx, cancel := context.WithCancel(context.Background())
	u.cancel = cancel
	u.sent = time.Time{}
	u.set(func(s *UpdateStatus) { s.State, s.Error, s.Done, s.Total = UpdateDownloading, "", 0, -1 })
	go u.download(ctx)
	return nil
}

func (u *Update) download(ctx context.Context) {
	err := u.o.Updater.Download(ctx, u.progress)
	u.mu.Lock()
	defer u.mu.Unlock()
	u.cancel()
	u.cancel = nil
	u.set(func(s *UpdateStatus) {
		switch {
		case err == nil:
			s.State = UpdateReady
			s.Done = s.Total
		case errors.Is(err, context.Canceled):
			s.State, s.Done, s.Total = UpdateAvailable, 0, 0
		default:
			s.State, s.Error = UpdateError, err.Error()
		}
	})
}

// progress records the bytes and sends at most one event per
// UpdateProgressEvery; the first and the last always go out.
func (u *Update) progress(done, total int64) {
	u.mu.Lock()
	defer u.mu.Unlock()
	if u.st.State != UpdateDownloading {
		return
	}
	u.st.Done, u.st.Total = done, total
	now := u.o.Now()
	if done != 0 && done != total && now.Sub(u.sent) < UpdateProgressEvery {
		return
	}
	u.sent = now
	u.set(func(*UpdateStatus) {})
}

// Cancel stops a running download; the state goes back to available.
func (u *Update) Cancel() {
	u.mu.Lock()
	defer u.mu.Unlock()
	if u.cancel != nil {
		u.cancel()
	}
}

// Restart puts the downloaded app in place and quits; the new app
// starts with the same arguments once this one has shut down.
// A failed swap leaves the old app and goes to the error state.
func (u *Update) Restart() error {
	u.mu.Lock()
	defer u.mu.Unlock()
	if u.st.State != UpdateReady {
		return ErrUpdateBusy
	}
	path, err := u.o.Updater.Apply()
	if err != nil {
		u.set(func(s *UpdateStatus) { s.State, s.Error = UpdateError, err.Error() })
		return err
	}
	u.o.Quit(path)
	return nil
}
