// Package spin plans the roulette strip motion of Rulka's Roulette.
//
// Rulka steps the speed once per frame with Time.deltaTime. The port uses
// the closed form of the same rules: piecewise constant acceleration, so
// Offset(plan, t) is exact for any t and any frame rate (ADR 005).
//
// The motion has no randomness: content is random (internal/random),
// the strip is not. The package has no clock; callers pass t.
package spin

import (
	"math"

	"rulka_wails/internal/config"
)

// SnapTime is the winner snap of AdjustWinner, in seconds.
const SnapTime = 0.5

// Phase is one step of Roulette.ControlSpeed.
type Phase int

const (
	Accelerate Phase = iota
	Rolling
	Decelerate
	Snap
	Done
)

func (p Phase) String() string {
	switch p {
	case Accelerate:
		return "accelerate"
	case Rolling:
		return "rolling"
	case Decelerate:
		return "decelerate"
	case Snap:
		return "snap"
	}
	return "done"
}

// Motion holds the speed settings, in px/s, px/s² and s.
type Motion struct {
	MoveSpeed     float64 `json:"moveSpeed"`
	Acceleration  float64 `json:"acceleration"`
	EvenMoveTimer float64 `json:"evenMoveTimer"`
	Deceleration  float64 `json:"deceleration"`
}

// NewMotion reads the speed settings from c.
func NewMotion(c config.Config) Motion {
	return Motion{
		MoveSpeed:     c.MoveSpeed,
		Acceleration:  c.Acceleration,
		EvenMoveTimer: c.EvenMoveTimer,
		Deceleration:  c.Deceleration,
	}
}

// State is the strip at one moment: offset in px, speed in px/s (up > 0).
type State struct {
	Offset float64 `json:"offset"`
	Speed  float64 `json:"speed"`
}

// Segment is one phase with constant acceleration.
type Segment struct {
	Phase    Phase   `json:"phase"`
	Start    float64 `json:"start"`
	Duration float64 `json:"duration"`
	Offset   float64 `json:"offset"`
	Speed    float64 `json:"speed"`
	Accel    float64 `json:"accel"`
}

// Plan is one spin: phases from a start state to the winner.
type Plan struct {
	Start    State     `json:"start"`
	Segments []Segment `json:"segments"`
	// Winner is the cell snapped to the centre, or −1 if none.
	Winner int `json:"winner"`
	// Final is the offset when the plan ends.
	Final float64 `json:"final"`
	// Duration is the plan length in seconds.
	Duration float64 `json:"duration"`
}

// Roll is Roulette.Roll from state s: Accelerate, Rolling, Decelerate,
// then the winner snap. has reports whether a cell has content (nil: all).
//
// From a moving strip this is Roll while rolling: acceleration starts
// from the current speed and Rolling lasts a full EvenMoveTimer again.
func Roll(m Motion, l Layout, s State, has func(int) bool) Plan {
	b := builder{plan: Plan{Start: s}, at: s}
	v := s.Speed
	switch {
	case m.Acceleration == 0:
		v = m.MoveSpeed
	case v < m.MoveSpeed:
		b.add(Accelerate, (m.MoveSpeed-v)/m.Acceleration, m.Acceleration)
		v = m.MoveSpeed
	}
	b.at.Speed = v
	b.add(Rolling, m.EvenMoveTimer, 0)
	return b.finish(m, l, has)
}

// Stop is Roulette.StopRoll from state s: Decelerate, then the winner snap.
//
// From rest it is only the snap; this is Rulka's repeated Stop quirk.
func Stop(m Motion, l Layout, s State, has func(int) bool) Plan {
	b := builder{plan: Plan{Start: s}, at: s}
	return b.finish(m, l, has)
}

type builder struct {
	plan Plan
	at   State
	t    float64
}

// add appends a phase of duration d and acceleration a, if d > 0.
func (b *builder) add(p Phase, d, a float64) {
	if d <= 0 {
		return
	}
	g := Segment{Phase: p, Start: b.t, Duration: d, Offset: b.at.Offset, Speed: b.at.Speed, Accel: a}
	b.plan.Segments = append(b.plan.Segments, g)
	b.at = g.end()
	b.t += d
}

// finish adds Decelerate and ChooseWinner.
//
// Decelerate runs while speed > 0 and then sets speed to 0. A deceleration
// below 1 would never stop in Rulka; it is raised to config.DecelerationMin.
func (b *builder) finish(m Motion, l Layout, has func(int) bool) Plan {
	if b.at.Speed > 0 {
		d := math.Max(m.Deceleration, config.DecelerationMin)
		b.add(Decelerate, b.at.Speed/d, -d)
	}
	b.at.Speed = 0
	b.plan.Winner = -1
	if i, ok := l.Central(b.at.Offset, has); ok {
		b.plan.Winner = i
		b.at.Speed = -l.Y(i, b.at.Offset) / SnapTime
		b.add(Snap, SnapTime, 0)
		b.at.Speed = 0
	}
	b.plan.Final = b.at.Offset
	b.plan.Duration = b.t
	return b.plan
}

func (g Segment) end() State {
	return State{
		Offset: g.Offset + g.Speed*g.Duration + g.Accel*g.Duration*g.Duration/2,
		Speed:  g.Speed + g.Accel*g.Duration,
	}
}

// segment is the phase running at t, or nil before the start or after the end.
func (p Plan) segment(t float64) *Segment {
	for i := range p.Segments {
		g := &p.Segments[i]
		if t >= g.Start && t < g.Start+g.Duration {
			return g
		}
	}
	return nil
}

// At is the strip state t seconds after the plan started.
//
// Before 0 it is the start state; after the end the strip rests at Final.
// A snap that ends exactly is exact: the winner lands on y = 0.
func (p Plan) At(t float64) State {
	if t < 0 {
		return p.Start
	}
	g := p.segment(t)
	if g == nil {
		return State{Offset: p.Final}
	}
	tau := t - g.Start
	return State{
		Offset: g.Offset + g.Speed*tau + g.Accel*tau*tau/2,
		Speed:  g.Speed + g.Accel*tau,
	}
}

// PhaseAt is the phase running at t; Done after the end.
// Before 0 it is the first phase.
func (p Plan) PhaseAt(t float64) Phase {
	if len(p.Segments) == 0 || t >= p.Duration {
		return Done
	}
	if t < 0 {
		return p.Segments[0].Phase
	}
	return p.segment(t).Phase
}

// Offset is the strip offset t seconds after the plan started.
func Offset(p Plan, t float64) float64 { return p.At(t).Offset }
