package roulette

import (
	"testing"
	"time"

	"rulka_wails/internal/autoroll"
	"rulka_wails/internal/config"
	"rulka_wails/internal/spin"
)

// spins counts the plans started (roll plans, not stop plans) in states.
func spins(r *recorder) int {
	r.mu.Lock()
	defer r.mu.Unlock()
	n := 0
	var last float64
	for _, st := range r.states {
		if st.Spin != nil && !st.Spin.Stop && st.Spin.StartedAt != last {
			n++
			last = st.Spin.StartedAt
		}
	}
	return n
}

func TestTimerPeriodSpins(t *testing.T) {
	s, clk := newTest(t, config.Default(), 10)
	rec := &recorder{}
	defer s.Subscribe(rec)()
	s.SetTimerPeriod(autoroll.Fields{0, 0, 0, 3})
	if e := s.TimerToggle(); e != autoroll.Started {
		t.Fatalf("TimerToggle = %q", e)
	}
	st := s.State().AutoRoll
	if !st.Running || st.Event != autoroll.Started || clk.pending() != 1 {
		t.Fatalf("after start %+v, %d timers", st, clk.pending())
	}
	clk.Advance(2 * time.Second)
	if s.State().Spinning {
		t.Fatal("spun before the period")
	}
	if c := s.State().AutoRoll.Clock; c != (autoroll.Fields{0, 0, 0, 2}) {
		t.Errorf("clock = %v", c)
	}
	clk.Advance(time.Second)
	st2 := s.State()
	if !st2.Spinning || !st2.Rolling {
		t.Fatal("no spin at the period")
	}
	if st2.Spin.StartedAt != millis(clk.Now()) {
		t.Errorf("spin started at %v, now %v", st2.Spin.StartedAt, millis(clk.Now()))
	}
	// Two more periods: the plan has ended in between (or restarts).
	clk.Advance(6 * time.Second)
	if n := spins(rec); n != 3 {
		t.Errorf("%d spins, want 3", n)
	}
	checkInvariants(t, s.State())
}

func TestTimerTicksOnWholeSeconds(t *testing.T) {
	s, clk := newTest(t, config.Default(), 0)
	clk.Advance(300 * time.Millisecond)
	s.TimerToggle()
	clk.Advance(999 * time.Millisecond)
	if c := s.State().AutoRoll.Clock; c != (autoroll.Fields{}) {
		t.Fatalf("ticked early: %v", c)
	}
	clk.Advance(time.Millisecond)
	clk.Advance(59 * time.Second)
	if c := s.State().AutoRoll.Clock; c != (autoroll.Fields{0, 0, 1, 0}) {
		t.Errorf("clock = %v", c)
	}
}

func TestTimerCountDownEnds(t *testing.T) {
	s, clk := newTest(t, config.Default(), 10)
	s.TimerSwitchDirection()
	if s.State().AutoRoll.Forward {
		t.Fatal("still forward")
	}
	s.SetTimerClock(autoroll.Fields{0, 0, 0, 3})
	s.SetTimerPeriod(autoroll.Fields{0, 0, 0, 5})
	s.TimerToggle()
	clk.Advance(2 * time.Second)
	if s.State().Spinning {
		t.Fatal("spun before zero")
	}
	clk.Advance(time.Second)
	st := s.State()
	if st.AutoRoll.Running || st.AutoRoll.Event != autoroll.Ended || st.AutoRoll.Clock != (autoroll.Fields{}) {
		t.Errorf("after end %+v", st.AutoRoll)
	}
	if !st.Spinning {
		t.Error("count-down end did not spin (0 % period == 0)")
	}
	// No tick is armed after the end; only the spin end is.
	clk.AdvanceSec(st.Spin.Plan.Duration + 1)
	if clk.pending() != 0 {
		t.Errorf("%d timers pending", clk.pending())
	}
}

func TestTimerPauseResume(t *testing.T) {
	s, clk := newTest(t, config.Default(), 0)
	s.TimerToggle()
	clk.Advance(2500 * time.Millisecond)
	if e := s.TimerToggle(); e != autoroll.Paused {
		t.Fatalf("TimerToggle = %q", e)
	}
	if clk.pending() != 0 {
		t.Fatalf("%d timers pending after pause", clk.pending())
	}
	clk.Advance(10 * time.Second)
	if c := s.State().AutoRoll.Clock; c != (autoroll.Fields{0, 0, 0, 2}) {
		t.Fatalf("paused clock = %v", c)
	}
	// Resume: the first tick is a full second later.
	s.TimerToggle()
	clk.Advance(999 * time.Millisecond)
	if c := s.State().AutoRoll.Clock; c != (autoroll.Fields{0, 0, 0, 2}) {
		t.Fatalf("ticked early: %v", c)
	}
	clk.Advance(time.Millisecond)
	if c := s.State().AutoRoll.Clock; c != (autoroll.Fields{0, 0, 0, 3}) {
		t.Errorf("clock = %v", c)
	}
}

func TestTimerStop(t *testing.T) {
	s, clk := newTest(t, config.Default(), 0)
	rec := &recorder{}
	defer s.Subscribe(rec)()
	if s.TimerStop() {
		t.Fatal("TimerStop before start worked")
	}
	if rec.len() != 0 {
		t.Fatal("ignored stop sent a state")
	}
	s.TimerToggle()
	clk.Advance(4 * time.Second)
	if !s.TimerStop() {
		t.Fatal("TimerStop refused")
	}
	st := s.State().AutoRoll
	if st.Running || st.Clock != (autoroll.Fields{}) || st.Event != autoroll.Stopped {
		t.Errorf("after stop %+v", st)
	}
	if clk.pending() != 0 {
		t.Errorf("%d timers pending", clk.pending())
	}
}

func TestTimerTickIgnoredDuringSnap(t *testing.T) {
	s, clk := newTest(t, config.Default(), 10)
	s.Spin()
	p := s.State().Spin.Plan
	at := p.Duration - spin.SnapTime/2
	if at < 1 {
		t.Fatalf("plan of %v s is too short", p.Duration)
	}
	s.SetTimerPeriod(autoroll.Fields{0, 0, 0, 1})
	// Start the timer so its first tick lands inside the snap.
	clk.AdvanceSec(at - 1)
	s.TimerToggle()
	clk.Advance(time.Second)
	st := s.State()
	if !st.Spinning || st.Spin.StartedAt != millis(clk.Now().Add(-seconds(at))) {
		t.Fatal("the tick replaced the snap")
	}
	if c := st.AutoRoll.Clock; c != (autoroll.Fields{0, 0, 0, 1}) {
		t.Errorf("clock = %v", c)
	}
}

func TestTimerStaleTick(t *testing.T) {
	s, _ := newTest(t, config.Default(), 0)
	s.TimerToggle()
	s.mu.Lock()
	tok := s.auto.token
	s.mu.Unlock()
	s.TimerToggle()
	s.autoTick(tok) // cancelled tick fires late: ignored
	if c := s.State().AutoRoll.Clock; c != (autoroll.Fields{}) {
		t.Errorf("stale tick counted: %v", c)
	}
}

func TestTimerEditsAndClose(t *testing.T) {
	s, clk := newTest(t, config.Default(), 0)
	rec := &recorder{}
	defer s.Subscribe(rec)()
	s.SetTimerClock(autoroll.Fields{0, 1, 2, 3})
	s.SetTimerPeriod(autoroll.Fields{0, 0, 0, 90})
	st := s.State().AutoRoll
	if st.Clock != (autoroll.Fields{0, 1, 2, 3}) || st.Period != (autoroll.Fields{0, 0, 0, 90}) {
		t.Errorf("fields %v %v", st.Clock, st.Period)
	}
	if rec.len() != 2 {
		t.Errorf("%d states, want 2", rec.len())
	}
	s.TimerToggle()
	if p := s.State().AutoRoll.Period; p != (autoroll.Fields{0, 0, 1, 30}) {
		t.Errorf("period = %v", p)
	}
	s.Close()
	if clk.pending() != 0 {
		t.Errorf("%d timers pending after Close", clk.pending())
	}
}

func TestTimerSystemClock(t *testing.T) {
	if testing.Short() {
		t.Skip("real time")
	}
	s := New(Options{Config: config.Default(), RNG: fakeRNG{}})
	defer s.Close()
	done := make(chan State, 8)
	defer s.Subscribe(Func(func(st State) {
		if st.AutoRoll.Clock[3] == 1 {
			select {
			case done <- st:
			default:
			}
		}
	}))()
	s.TimerToggle()
	select {
	case <-done:
	case <-time.After(3 * time.Second):
		t.Fatal("no tick within 3 s")
	}
}
