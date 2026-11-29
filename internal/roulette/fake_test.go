package roulette

import (
	"fmt"
	"math"
	"path/filepath"
	"sort"
	"sync"
	"testing"
	"time"

	"rulka_wails/internal/config"
	"rulka_wails/internal/content"
)

// fakeClock is a manual clock. Advance runs due timers in order.
type fakeClock struct {
	mu     sync.Mutex
	now    time.Time
	timers []*fakeTimer
}

type fakeTimer struct {
	c       *fakeClock
	at      time.Time
	f       func()
	stopped bool
	fired   bool
}

func newClock() *fakeClock {
	return &fakeClock{now: time.Date(2026, 11, 29, 12, 0, 0, 0, time.UTC)}
}

func (c *fakeClock) Now() time.Time {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.now
}

func (c *fakeClock) AfterFunc(d time.Duration, f func()) Timer {
	c.mu.Lock()
	defer c.mu.Unlock()
	t := &fakeTimer{c: c, at: c.now.Add(d), f: f}
	c.timers = append(c.timers, t)
	return t
}

func (t *fakeTimer) Stop() bool {
	t.c.mu.Lock()
	defer t.c.mu.Unlock()
	was := !t.stopped && !t.fired
	t.stopped = true
	return was
}

// pending is the number of armed timers.
func (c *fakeClock) pending() int {
	c.mu.Lock()
	defer c.mu.Unlock()
	n := 0
	for _, t := range c.timers {
		if !t.stopped && !t.fired {
			n++
		}
	}
	return n
}

// Advance moves the clock by d, firing due timers at their time.
func (c *fakeClock) Advance(d time.Duration) {
	c.mu.Lock()
	end := c.now.Add(d)
	c.mu.Unlock()
	for {
		c.mu.Lock()
		var due *fakeTimer
		for _, t := range c.timers {
			if !t.stopped && !t.fired && !t.at.After(end) && (due == nil || t.at.Before(due.at)) {
				due = t
			}
		}
		if due == nil {
			c.now = end
			c.mu.Unlock()
			return
		}
		due.fired = true
		c.now = due.at
		c.mu.Unlock()
		due.f()
	}
}

// AdvanceSec is Advance in seconds.
func (c *fakeClock) AdvanceSec(s float64) { c.Advance(seconds(s)) }

// fakeRNG: Intn always 0, Perm is the identity. Picks are predictable.
type fakeRNG struct{}

func (fakeRNG) Intn(int) int { return 0 }

func (fakeRNG) Perm(n int) []int {
	p := make([]int, n)
	for i := range p {
		p[i] = i
	}
	return p
}

// recorder is a Subscriber that keeps every state.
type recorder struct {
	mu     sync.Mutex
	states []State
}

func (r *recorder) OnChange(st State) {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.states = append(r.states, st)
}

func (r *recorder) last() State {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.states[len(r.states)-1]
}

func (r *recorder) len() int {
	r.mu.Lock()
	defer r.mu.Unlock()
	return len(r.states)
}

// fakeItems makes n items a0 … a(n-1) with distinct paths.
func fakeItems(n int) []content.Item {
	out := make([]content.Item, n)
	for i := range out {
		name := fmt.Sprintf("a%d", i)
		out[i] = content.Item{Name: name, Path: filepath.Join("dir", name+".png"), Width: 100, Height: 50}
	}
	return out
}

// newTest returns a service with fakes and n fake items in the list.
func newTest(t *testing.T, c config.Config, n int) (*Service, *fakeClock) {
	t.Helper()
	clk := newClock()
	s := New(Options{Config: c, Clock: clk, RNG: fakeRNG{}})
	if n > 0 {
		s.mu.Lock()
		s.change(func() { s.setItems(s.register(fakeItems(n))) }, true)
		s.commit()
	}
	return s, clk
}

// present returns the item IDs of the present cells.
func present(st State) []int {
	l := st.Layout
	first, last := l.Range(st.Strip.High)
	var out []int
	for i := first; i <= last; i++ {
		out = append(out, st.Strip.Cells[i-st.Strip.First].Item)
	}
	return out
}

func near(a, b float64) bool { return math.Abs(a-b) < 1e-6 }

// checkInvariants verifies the strip bookkeeping in st.
func checkInvariants(t *testing.T, st State) {
	t.Helper()
	l := st.Layout
	first, last := l.Range(st.Strip.High)
	sf := st.Strip.First
	sl := sf + len(st.Strip.Cells) - 1
	if first < sf || last > sl {
		t.Fatalf("present %d..%d outside cells %d..%d", first, last, sf, sl)
	}
	ids := map[int]bool{}
	for _, e := range st.Items {
		ids[e.ID] = true
	}
	for _, e := range st.Strip.Retained {
		ids[e.ID] = true
	}
	for i, c := range st.Strip.Cells {
		if c.Item != 0 && !ids[c.Item] {
			t.Fatalf("cell %d shows unknown item %d", sf+i, c.Item)
		}
	}
}

func sortedCopy(v []int) []int {
	out := append([]int(nil), v...)
	sort.Ints(out)
	return out
}
