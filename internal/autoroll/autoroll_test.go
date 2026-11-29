package autoroll

import "testing"

// ticks runs n ticks and returns the tick numbers (1-based) that rolled.
func ticks(t *Timer, n int) []int {
	var out []int
	for i := 1; i <= n; i++ {
		if t.Tick() {
			out = append(out, i)
		}
	}
	return out
}

func eq(a, b []int) bool {
	if len(a) != len(b) {
		return false
	}
	for i := range a {
		if a[i] != b[i] {
			return false
		}
	}
	return true
}

func TestFieldsSeconds(t *testing.T) {
	cases := []struct {
		f    Fields
		want int64
	}{
		{Fields{}, 0},
		{Fields{0, 0, 0, 5}, 5},
		{Fields{0, 0, 1, 30}, 90},
		{Fields{0, 0, 0, 90}, 90},
		{Fields{1, 2, 3, 4}, 86400 + 7200 + 180 + 4},
		{Fields{99, 99, 99, 99}, 99*86400 + 99*3600 + 99*60 + 99},
	}
	for _, c := range cases {
		if got := c.f.Seconds(); got != c.want {
			t.Errorf("%v.Seconds() = %d, want %d", c.f, got, c.want)
		}
	}
}

func TestSplit(t *testing.T) {
	cases := []struct {
		sec  int64
		want Fields
	}{
		{0, Fields{}},
		{90, Fields{0, 0, 1, 30}},
		{86400 + 3661, Fields{1, 1, 1, 1}},
		{-1, Fields{0, 0, 0, -1}},
		{-3661, Fields{0, -1, -1, -1}},
		{150 * 86400, Fields{150, 0, 0, 0}},
	}
	for _, c := range cases {
		if got := Split(c.sec); got != c.want {
			t.Errorf("Split(%d) = %v, want %v", c.sec, got, c.want)
		}
	}
}

func TestNew(t *testing.T) {
	st := New().State()
	if st != (State{Forward: true}) {
		t.Errorf("New state = %+v", st)
	}
}

func TestSetFieldsClamp(t *testing.T) {
	tm := New()
	tm.SetClock(Fields{-1, 100, 5, 99})
	tm.SetPeriod(Fields{0, 0, 120, -3})
	st := tm.State()
	if st.Clock != (Fields{0, 99, 5, 99}) || st.Period != (Fields{0, 0, 99, 0}) {
		t.Errorf("clamped = %v %v", st.Clock, st.Period)
	}
	if st.Seq != 0 {
		t.Errorf("edits made events: %d", st.Seq)
	}
}

func TestCountUpPeriod(t *testing.T) {
	tm := New()
	tm.SetPeriod(Fields{0, 0, 0, 3})
	if e := tm.Toggle(); e != Started {
		t.Fatalf("Toggle = %q", e)
	}
	st := tm.State()
	if !st.Running || st.Event != Started || st.Seq != 1 {
		t.Fatalf("after start %+v", st)
	}
	// Nothing at t=0; a roll every 3 s from the first tick on.
	if got := ticks(tm, 10); !eq(got, []int{3, 6, 9}) {
		t.Errorf("rolls at %v", got)
	}
	if c := tm.State().Clock; c != (Fields{0, 0, 0, 10}) {
		t.Errorf("clock = %v", c)
	}
}

func TestPeriodNormalizedAtStart(t *testing.T) {
	tm := New()
	tm.SetPeriod(Fields{0, 0, 0, 90})
	if p := tm.State().Period; p != (Fields{0, 0, 0, 90}) {
		t.Fatalf("period before start = %v", p)
	}
	tm.Toggle()
	if p := tm.State().Period; p != (Fields{0, 0, 1, 30}) {
		t.Errorf("period after start = %v", p)
	}
}

func TestZeroPeriodNeverRolls(t *testing.T) {
	tm := New()
	tm.Toggle()
	if got := ticks(tm, 5); got != nil {
		t.Errorf("rolls at %v", got)
	}
}

func TestPeriodOfAbsoluteTime(t *testing.T) {
	// The clock starts at 00:00:00:04: rolls at 6 and 9 s, ticks 2 and 5.
	tm := New()
	tm.SetClock(Fields{0, 0, 0, 4})
	tm.SetPeriod(Fields{0, 0, 0, 3})
	tm.Toggle()
	if got := ticks(tm, 5); !eq(got, []int{2, 5}) {
		t.Errorf("rolls at %v", got)
	}
}

func TestCountDownEndsAtZero(t *testing.T) {
	tm := New()
	tm.SwitchDirection()
	if tm.State().Forward {
		t.Fatal("still forward")
	}
	tm.SetClock(Fields{0, 0, 0, 5})
	tm.SetPeriod(Fields{0, 0, 0, 2})
	tm.Toggle()
	// 4,3,2,1,0: rolls at 4, 2 and 0 s (0 % 2 == 0), then ends.
	if got := ticks(tm, 5); !eq(got, []int{1, 3, 5}) {
		t.Errorf("rolls at %v", got)
	}
	st := tm.State()
	if st.Running || st.Event != Ended || st.Seq != 2 || st.Clock != (Fields{}) {
		t.Errorf("after end %+v", st)
	}
	if tm.Tick() {
		t.Error("tick after end rolled")
	}
}

func TestCountDownFromZeroGoesNegative(t *testing.T) {
	// Rulka's quirk: a count-down from zero never hits zero again.
	tm := New()
	tm.SwitchDirection()
	tm.SetPeriod(Fields{0, 0, 0, 2})
	tm.Toggle()
	if got := ticks(tm, 4); !eq(got, []int{2, 4}) {
		t.Errorf("rolls at %v", got)
	}
	st := tm.State()
	if !st.Running || st.Clock != (Fields{0, 0, 0, -4}) {
		t.Errorf("state %+v", st)
	}
}

func TestPauseResume(t *testing.T) {
	tm := New()
	tm.SetPeriod(Fields{0, 0, 0, 4})
	tm.Toggle()
	ticks(tm, 3)
	if e := tm.Toggle(); e != Paused {
		t.Fatalf("Toggle = %q", e)
	}
	st := tm.State()
	if st.Running || st.Event != Paused || st.Clock != (Fields{0, 0, 0, 3}) {
		t.Fatalf("paused %+v", st)
	}
	if tm.Tick() || tm.State().Clock != (Fields{0, 0, 0, 3}) {
		t.Fatal("paused clock ticked")
	}
	// Resume reads the fields again: an edit while paused counts.
	tm.SetClock(Fields{0, 0, 0, 6})
	tm.Toggle()
	if got := ticks(tm, 2); !eq(got, []int{2}) {
		t.Errorf("rolls at %v", got)
	}
}

func TestEditWhileRunningIsOverwritten(t *testing.T) {
	tm := New()
	tm.Toggle()
	tm.SetClock(Fields{0, 0, 0, 50})
	tm.Tick()
	if c := tm.State().Clock; c != (Fields{0, 0, 0, 1}) {
		t.Errorf("clock = %v", c)
	}
}

func TestStop(t *testing.T) {
	tm := New()
	tm.SetClock(Fields{0, 0, 0, 7})
	if tm.Stop() {
		t.Fatal("Stop before the first start worked")
	}
	if c := tm.State().Clock; c != (Fields{0, 0, 0, 7}) {
		t.Fatalf("clock reset before start: %v", c)
	}
	tm.Toggle()
	ticks(tm, 2)
	if !tm.Stop() {
		t.Fatal("Stop refused")
	}
	st := tm.State()
	if st.Running || st.Clock != (Fields{}) || st.Event != Stopped || st.Seq != 2 {
		t.Errorf("after stop %+v", st)
	}
	// Stop also works while paused, and after an end.
	tm.SetClock(Fields{0, 0, 0, 3})
	if !tm.Stop() || tm.State().Clock != (Fields{}) {
		t.Error("Stop while stopped")
	}
}

func TestSwitchDirectionWhileRunning(t *testing.T) {
	tm := New()
	tm.SetClock(Fields{0, 0, 0, 2})
	tm.Toggle()
	tm.Tick() // 3
	tm.SwitchDirection()
	tm.Tick() // 2
	tm.Tick() // 1
	tm.Tick() // 0: ends
	st := tm.State()
	if st.Running || st.Event != Ended {
		t.Errorf("state %+v", st)
	}
}

func TestCountUpFromNegativeEndsAtZero(t *testing.T) {
	tm := New()
	tm.SwitchDirection()
	tm.Toggle()
	tm.Tick() // -1
	tm.SwitchDirection()
	tm.Tick() // 0
	if st := tm.State(); st.Running || st.Event != Ended {
		t.Errorf("state %+v", st)
	}
}
