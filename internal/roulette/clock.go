package roulette

import "time"

// Clock is the time source of the service. Tests inject a fake.
type Clock interface {
	// Now is the current time.
	Now() time.Time
	// AfterFunc calls f in its own goroutine after d.
	AfterFunc(d time.Duration, f func()) Timer
}

// Timer is a pending AfterFunc call.
type Timer interface {
	// Stop cancels the call; false if it already ran or was stopped.
	Stop() bool
}

// SystemClock is the wall clock: time.Now and time.AfterFunc.
func SystemClock() Clock { return systemClock{} }

type systemClock struct{}

func (systemClock) Now() time.Time { return time.Now() }

func (systemClock) AfterFunc(d time.Duration, f func()) Timer {
	return time.AfterFunc(d, f)
}

// seconds turns plan seconds into a Duration.
func seconds(s float64) time.Duration {
	return time.Duration(s * float64(time.Second))
}

// millis is t in Unix milliseconds with a fraction, for JS Date.now().
func millis(t time.Time) float64 {
	return float64(t.UnixMicro()) / 1000
}
