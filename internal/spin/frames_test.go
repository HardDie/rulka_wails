package spin

import (
	"math"
	"testing"
)

// rulkaFrames replays Roulette.Roll frame by frame with a fixed dt, in
// float32 like Unity. Frame 0 runs the coroutine up to its first yield
// (Roll from a click); every later frame runs Update (MoveCells), then
// the coroutine. It returns the offset when ChooseWinner runs and the
// offset after the snap.
func rulkaFrames(m Motion, l Layout, s State, dt float32) (chosen, final float64, winner int) {
	pos, speed := float32(s.Offset), float32(s.Speed)
	var rollTime, waited float32
	phase := Accelerate
	if m.Acceleration == 0 {
		speed = float32(m.MoveSpeed)
		phase = Rolling
	}
	// step runs the coroutine until its next yield; false when it ended.
	step := func() bool {
		for {
			switch phase {
			case Accelerate:
				if speed < float32(m.MoveSpeed) {
					speed += float32(m.Acceleration) * dt
					return true
				}
				phase = Rolling
			case Rolling:
				if rollTime < float32(m.EvenMoveTimer) {
					rollTime += dt
					return true
				}
				phase = Decelerate
			case Decelerate:
				if speed > 0 {
					speed -= float32(m.Deceleration) * dt
					return true
				}
				speed = 0
				chosen = float64(pos)
				winner, _ = l.Central(chosen, nil)
				speed = float32(-l.Y(winner, chosen) / SnapTime)
				phase = Snap
				return true
			case Snap:
				waited += dt
				if waited < SnapTime-1e-6 {
					return true
				}
				speed = 0
				return false
			}
		}
	}
	step()
	for {
		if speed != 0 {
			pos += speed * dt
		}
		if !step() {
			return chosen, float64(pos), winner
		}
	}
}

// The closed form is the dt → 0 limit of Rulka's frame loop.
//
// Rulka's own stop point depends on the frame rate. The last Accelerate
// frame overshoots MoveSpeed by up to a·dt, and Decelerate turns that
// into v·a·dt/d extra px; a few more frames of travel come from where
// each phase ends. So the bound is v·dt·(3 + a/d): about 380 px at 30 fps
// and 80 px at 144 fps, at defaults. The winner is centred either way.
func TestClosedFormMatchesFrames(t *testing.T) {
	m, l := defaults()
	for _, fps := range []float32{30, 60, 144, 240} {
		dt := 1 / fps
		for _, s := range []State{{}, {Offset: 3000, Speed: 1000}} {
			p := Roll(m, l, s, nil)
			chosen, final, winner := rulkaFrames(m, l, s, dt)
			want := p.At(p.Segments[len(p.Segments)-1].Start).Offset
			diff := chosen - want
			t.Logf("%3.0f fps, start %+v: stop %+.1f px, winner %d vs %d", fps, s, diff, winner, p.Winner)
			if bound := m.MoveSpeed * float64(dt) * (3 + m.Acceleration/m.Deceleration); math.Abs(diff) > bound {
				t.Errorf("%v fps: stop differs by %v px", fps, diff)
			}
			if y := l.Y(winner, final); math.Abs(y) > 0.05*l.Step() {
				t.Errorf("%v fps: Rulka's winner is off centre by %v", fps, y)
			}
		}
	}
}
