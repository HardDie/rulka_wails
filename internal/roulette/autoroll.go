package roulette

import (
	"time"

	"rulka_wails/internal/autoroll"
)

// Auto-roll timer (TriggerTimer, Mechanics §9). Go ticks it, not the
// webview: a hidden window throttles JS timers (ADR 014).
//
// Ticks fall on whole seconds after the start, like TimerCoroutine with
// its drift correction. A period hit calls Spin in the same change.

// autoState is the timer part of the service. s.mu guards it.
type autoState struct {
	t     *autoroll.Timer
	timer Timer
	token int
	// next is when the next tick is due.
	next time.Time
}

// stopAuto cancels the pending tick.
func (s *Service) stopAuto() {
	if s.auto.timer != nil {
		s.auto.timer.Stop()
		s.auto.timer = nil
	}
	s.auto.token++
}

// armAuto schedules the tick at s.auto.next.
func (s *Service) armAuto() {
	s.stopAuto()
	tok := s.auto.token
	d := max(s.auto.next.Sub(s.clock.Now()), 0)
	s.auto.timer = s.clock.AfterFunc(d, func() { s.autoTick(tok) })
}

// autoTick is one second of the clock.
func (s *Service) autoTick(tok int) {
	s.mu.Lock()
	if tok != s.auto.token || !s.auto.t.State().Running {
		s.mu.Unlock()
		return
	}
	s.auto.timer = nil
	if s.auto.t.Tick() {
		s.spinLocked()
	}
	if s.auto.t.State().Running {
		s.auto.next = s.auto.next.Add(time.Second)
		s.armAuto()
	}
	s.commit()
}

// TimerToggle is the timer's play/pause button.
func (s *Service) TimerToggle() autoroll.Event {
	s.mu.Lock()
	e := s.auto.t.Toggle()
	if e == autoroll.Started {
		s.auto.next = s.clock.Now().Add(time.Second)
		s.armAuto()
	} else {
		s.stopAuto()
	}
	s.commit()
	return e
}

// TimerStop is the timer's stop button; false before the first start.
func (s *Service) TimerStop() bool {
	s.mu.Lock()
	if !s.auto.t.Stop() {
		s.mu.Unlock()
		return false
	}
	s.stopAuto()
	s.commit()
	return true
}

// TimerSwitchDirection is the timer's direction toggle.
func (s *Service) TimerSwitchDirection() {
	s.mu.Lock()
	s.auto.t.SwitchDirection()
	s.commit()
}

// SetTimerClock is an edit of the clock fields.
func (s *Service) SetTimerClock(f autoroll.Fields) {
	s.mu.Lock()
	s.auto.t.SetClock(f)
	s.commit()
}

// SetTimerPeriod is an edit of the period fields.
func (s *Service) SetTimerPeriod(f autoroll.Fields) {
	s.mu.Lock()
	s.auto.t.SetPeriod(f)
	s.commit()
}
