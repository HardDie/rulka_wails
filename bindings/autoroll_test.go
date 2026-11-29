package bindings

import (
	"testing"

	"rulka_wails/internal/autoroll"
)

func TestTimerActions(t *testing.T) {
	e := newEnv(t, "")
	if e.r.TimerStop() {
		t.Error("TimerStop before start")
	}
	e.r.SetTimerClock(0, 0, 1, 5)
	e.r.SetTimerPeriod(0, 0, 0, 90)
	e.r.TimerSwitchDirection()
	st := e.rt.lastEvent().AutoRoll
	if st.Clock != (autoroll.Fields{0, 0, 1, 5}) || st.Period != (autoroll.Fields{0, 0, 0, 90}) || st.Forward {
		t.Fatalf("fields %+v", st)
	}
	if got := e.r.TimerToggle(); got != "start" {
		t.Errorf("TimerToggle = %q", got)
	}
	st = e.rt.lastEvent().AutoRoll
	if !st.Running || st.Period != (autoroll.Fields{0, 0, 1, 30}) {
		t.Errorf("after start %+v", st)
	}
	if got := e.r.TimerToggle(); got != "pause" {
		t.Errorf("TimerToggle = %q", got)
	}
	if !e.r.TimerStop() || e.r.State().AutoRoll.Clock != (autoroll.Fields{}) {
		t.Error("TimerStop")
	}
}
