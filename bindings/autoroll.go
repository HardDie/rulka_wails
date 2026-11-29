package bindings

import "rulka_wails/internal/autoroll"

// Auto-roll timer (TriggerTimer and Period, ADR 014).

// TimerToggle is the timer's play/pause button: "start" or "pause".
func (r *Roulette) TimerToggle() string { return string(r.svc.TimerToggle()) }

// TimerStop is the timer's stop button; false before the first start.
func (r *Roulette) TimerStop() bool { return r.svc.TimerStop() }

// TimerSwitchDirection is the timer's direction toggle.
func (r *Roulette) TimerSwitchDirection() { r.svc.TimerSwitchDirection() }

// SetTimerClock is an edit of the clock fields.
func (r *Roulette) SetTimerClock(days, hours, minutes, seconds int) {
	r.svc.SetTimerClock(autoroll.Fields{days, hours, minutes, seconds})
}

// SetTimerPeriod is an edit of the period fields.
func (r *Roulette) SetTimerPeriod(days, hours, minutes, seconds int) {
	r.svc.SetTimerPeriod(autoroll.Fields{days, hours, minutes, seconds})
}
