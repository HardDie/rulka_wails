// Package autoroll is Rulka's auto-roll timer (CustomTimer and
// TriggerTimer, docs/wiki/Mechanics.md §9), without a clock.
//
// The owner calls Tick once a second while State().Running is true.
// Tick reports when the period is hit; the owner then rolls.
// Timer values are not saved, as in Rulka.
package autoroll

// MaxField is the highest value of one field: two digits (chars 2).
const MaxField = 99

// Fields are the four input fields: days, hours, minutes, seconds.
// Like Rulka's TMP fields they hold what was typed (90 seconds stays
// 00:00:00:90) until the timer writes them back normalized (SetFields).
type Fields [4]int

// Seconds is ReadFields().TotalSeconds.
func (f Fields) Seconds() int64 {
	return ((int64(f[0])*24+int64(f[1]))*60+int64(f[2]))*60 + int64(f[3])
}

// Split is SetFields: TimeSpan components of sec.
// For a negative sec every component is zero or negative, as in .NET.
func Split(sec int64) Fields {
	return Fields{int(sec / 86400), int(sec % 86400 / 3600), int(sec % 3600 / 60), int(sec % 60)}
}

// clamp keeps each field in 0…MaxField (an integer field of 2 chars).
func clamp(f Fields) Fields {
	for i, v := range f {
		f[i] = min(max(v, 0), MaxField)
	}
	return f
}

// Event is the last thing the timer did; the frontend plays its sound.
type Event string

// Events. Ticks and field edits make none.
const (
	None Event = ""
	// Started: play pressed (TimerStart sound).
	Started Event = "start"
	// Paused: play pressed while running (ButtonClick sound).
	Paused Event = "pause"
	// Stopped: the stop button (no sound in Rulka's image module).
	Stopped Event = "stop"
	// Ended: a tick reached 00:00:00:00 (TimerStop sound).
	Ended Event = "end"
)

// State is what the timer controls draw.
type State struct {
	// Running: the clock ticks; the play button shows pause.
	Running bool `json:"running"`
	// Forward: counting up. The direction button shows revertedDirection.
	Forward bool `json:"forward"`
	// Clock is the TriggerTimer fields.
	Clock Fields `json:"clock"`
	// Period is the Period fields, read when the clock starts.
	Period Fields `json:"period"`
	// Event is the last event; Seq grows with each one.
	Event Event  `json:"event"`
	Seq   uint64 `json:"seq"`
}

// Timer is the clock and its period. The zero value is not ready; use New.
type Timer struct {
	st State
	// cur is CustomTimer.currentTime in seconds, period the period read
	// at start (TriggerTimer.timeInSeconds).
	cur, period int64
	// begun is Rulka's routine != null: the clock has started once.
	begun bool
}

// New is CustomTimer.Start with direction 1: 00:00:00:00, counting up.
func New() *Timer {
	return &Timer{st: State{Forward: true}}
}

// State returns the current state.
func (t *Timer) State() State { return t.st }

func (t *Timer) emit(e Event) {
	t.st.Event = e
	t.st.Seq++
}

// Toggle is the play/pause button (StartTimer).
//
// Running: pause; the fields keep the time. Otherwise: read the clock
// and period fields, write the period back normalized, start.
func (t *Timer) Toggle() Event {
	if t.st.Running {
		t.st.Running = false
		t.emit(Paused)
		return Paused
	}
	t.cur = t.st.Clock.Seconds()
	t.period = t.st.Period.Seconds()
	t.st.Period = Split(t.period)
	t.st.Running = true
	t.begun = true
	t.emit(Started)
	return Started
}

// Stop is the stop button (StopTimer(manual: true)): the clock stops and
// reads 00:00:00:00. Before the first start it does nothing (false).
func (t *Timer) Stop() bool {
	if !t.begun {
		return false
	}
	t.st.Running = false
	t.st.Clock = Fields{}
	t.emit(Stopped)
	return true
}

// SwitchDirection is the direction toggle; it applies at the next tick.
func (t *Timer) SwitchDirection() {
	t.st.Forward = !t.st.Forward
}

// SetClock is an edit of the clock fields. While running, the next tick
// overwrites it, as in Rulka.
func (t *Timer) SetClock(f Fields) { t.st.Clock = clamp(f) }

// SetPeriod is an edit of the period fields; the next start reads it.
func (t *Timer) SetPeriod(f Fields) { t.st.Period = clamp(f) }

// Tick is one second of the running clock (TimerCoroutine):
// count, write the fields, check the period, end at zero.
//
// roll is PeriodCheck: period > 0 and the time is a multiple of it.
// It is checked before the end, so a count-down rolls at zero.
// A stopped clock does nothing.
func (t *Timer) Tick() (roll bool) {
	if !t.st.Running {
		return false
	}
	if t.st.Forward {
		t.cur++
	} else {
		t.cur--
	}
	t.st.Clock = Split(t.cur)
	roll = t.period > 0 && t.cur%t.period == 0
	if t.cur == 0 {
		t.st.Running = false
		t.emit(Ended)
	}
	return roll
}
