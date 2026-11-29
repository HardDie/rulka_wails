package spin

import (
	"math"
	"testing"

	"rulka_wails/internal/config"
)

const field = 1020 // cell area height at module defaults

func defaults() (Motion, Layout) {
	c := config.Default()
	return NewMotion(c), NewLayout(c, field)
}

func near(t *testing.T, name string, got, want, tol float64) {
	t.Helper()
	if math.Abs(got-want) > tol {
		t.Errorf("%s = %v, want %v ±%v", name, got, want, tol)
	}
}

func TestLayoutDefaults(t *testing.T) {
	_, l := defaults()
	if l.Count != 5 {
		t.Fatalf("Count = %d, want 5", l.Count)
	}
	for name, c := range map[string][2]float64{
		"Step":     {l.Step(), 206},
		"Border":   {l.Border(), 618},
		"Top":      {l.Top(), 412},
		"SpawnY":   {l.SpawnY(), -412},
		"DisposeY": {l.DisposeY(), 731},
		"ImpactY":  {l.ImpactY(), 108},
		"Y(2,0)":   {l.Y(2, 0), 0},
		"Y(5,0)":   {l.Y(5, 0), -618},
	} {
		near(t, name, c[0], c[1], 0)
	}
	if f, last := l.Range(0); f != 0 || last != 5 {
		t.Errorf("Range(0) = %d..%d, want 0..5 (Fill spawns Count+1)", f, last)
	}
	if i, ok := l.Central(0, nil); !ok || i != 2 {
		t.Errorf("Central(0) = %d %v, want 2", i, ok)
	}
}

func TestRange(t *testing.T) {
	_, l := defaults()
	cases := []struct {
		offset      float64
		first, last int
	}{
		{0, 0, 5},
		{1, 0, 5},     // last cell −617 < spawn −412
		{206, 0, 5},   // last at −412: no spawn yet (num = 0)
		{207, 0, 6},   // last above spawn: one more cell
		{319, 0, 6},   // cell 0 at 731: kept
		{320, 1, 6},   // cell 0 at 732: disposed
		{2060, 9, 14}, // cell 14 exactly at spawn: none below yet
	}
	for _, c := range cases {
		f, last := l.Range(c.offset)
		if f != c.first || last != c.last {
			t.Errorf("Range(%v) = %d..%d, want %d..%d", c.offset, f, last, c.first, c.last)
		}
		// Every present cell is inside the window Rulka keeps.
		for i := f; i <= last; i++ {
			y := l.Y(i, c.offset)
			if y > l.DisposeY() || y < l.SpawnY()-l.Step() {
				t.Errorf("offset %v: cell %d at %v outside the strip", c.offset, i, y)
			}
		}
	}
}

func TestCentral(t *testing.T) {
	_, l := defaults()
	none := func(int) bool { return false }
	only := func(k int) func(int) bool { return func(i int) bool { return i == k } }
	cases := []struct {
		name   string
		offset float64
		has    func(int) bool
		want   int
		ok     bool
	}{
		{"on centre", 0, nil, 2, true},
		{"slightly up", 50, nil, 2, true},
		{"slightly down", -50, nil, 2, true},
		{"tie goes up", 103, nil, 2, true},
		{"past half", 104, nil, 3, true},
		{"empty centre: nearer below wins", 0, func(i int) bool { return i != 2 }, 3, true},
		{"above by a step is never picked", 0, only(1), -1, false},
		{"far below", 0, only(5), 5, true},
		{"all empty", 0, none, -1, false},
	}
	for _, c := range cases {
		i, ok := l.Central(c.offset, c.has)
		if i != c.want || ok != c.ok {
			t.Errorf("%s: Central = %d %v, want %d %v", c.name, i, ok, c.want, c.ok)
		}
	}
	// Cells 1000 px or more away are never picked.
	big := Layout{CellHeight: 900, RawCellHeight: 900, Gap: 1600, Field: 1020, Count: 1}
	if i, ok := big.Central(0, func(i int) bool { return i != 0 }); ok {
		t.Errorf("Central with far cells = %d, want none", i)
	}
}

func TestTicks(t *testing.T) {
	_, l := defaults()
	prev := l.InitialTouched()
	if prev != 0 {
		t.Fatalf("InitialTouched = %d, want 0", prev)
	}
	// Quirk: cell 1 (y 206) is above the line but unmarked: first frame ticks.
	last, n := l.Ticks(prev, 1)
	if last != 1 || n != 1 {
		t.Errorf("first frame: %d %d, want 1 1", last, n)
	}
	// Cell 2 crosses at offset 108 (strictly above).
	if _, n := l.Ticks(last, 108); n != 0 {
		t.Errorf("at the line: %d ticks, want 0", n)
	}
	if last, n = l.Ticks(last, 108.5); last != 2 || n != 1 {
		t.Errorf("past the line: %d %d, want 2 1", last, n)
	}
	// Moving down does not untick; moving up again does not retick.
	if last2, n := l.Ticks(last, 0); last2 != 2 || n != 0 {
		t.Errorf("down: %d %d", last2, n)
	}
	// A big jump crosses several cells in one frame.
	if _, n := l.Ticks(last, 108.5+3*206); n != 3 {
		t.Errorf("jump: %d ticks, want 3", n)
	}
	small := Layout{CellHeight: 196, RawCellHeight: 196, Gap: 10, Field: 196, Count: 1}
	if small.InitialTouched() != -1 {
		t.Errorf("InitialTouched(1 cell) = %d, want -1", small.InitialTouched())
	}
}

func TestNewLayoutRawHeight(t *testing.T) {
	c := config.Default()
	c.CellHeight = 10 // below the getter floor of 30
	l := NewLayout(c, field)
	if l.CellHeight != 30 || l.RawCellHeight != 10 {
		t.Fatalf("heights = %v %v, want 30 10", l.CellHeight, l.RawCellHeight)
	}
	near(t, "Top", l.Top(), 510+15+10-10-10, 1e-9)
	near(t, "ImpactY", l.ImpactY(), 5+10, 1e-9)
}

func TestRollDefaults(t *testing.T) {
	m, l := defaults()
	p := Roll(m, l, State{}, nil)

	phases := []Phase{Accelerate, Rolling, Decelerate, Snap}
	durations := []float64{2.5, 2, 2000.0 / 300, 0.5}
	if len(p.Segments) != len(phases) {
		t.Fatalf("segments = %+v", p.Segments)
	}
	for i, g := range p.Segments {
		if g.Phase != phases[i] {
			t.Errorf("segment %d phase %v, want %v", i, g.Phase, phases[i])
		}
		near(t, g.Phase.String()+" duration", g.Duration, durations[i], 1e-9)
	}
	// 2500 + 4000 + 2000²/600 px before the snap.
	end := 2500 + 4000 + 2000.0*2000/600
	near(t, "offset at snap", p.At(p.Segments[3].Start).Offset, end, 1e-6)
	near(t, "speed at snap", p.Segments[2].end().Speed, 0, 1e-9)

	// The plan stops on the winner.
	if want, _ := l.Central(end, nil); p.Winner != want {
		t.Errorf("Winner = %d, want %d", p.Winner, want)
	}
	near(t, "winner y", l.Y(p.Winner, p.Final), 0, 1e-9)
	near(t, "Offset(end)", Offset(p, p.Duration), p.Final, 0)
	near(t, "Offset(after)", Offset(p, p.Duration+10), p.Final, 0)
	near(t, "Duration", p.Duration, 2.5+2+2000.0/300+0.5, 1e-9)
	if s := p.At(p.Duration + 1); s.Speed != 0 {
		t.Errorf("speed after end = %v", s.Speed)
	}
}

func TestOffsetContinuous(t *testing.T) {
	m, l := defaults()
	p := Roll(m, l, State{Offset: 123, Speed: 0}, nil)
	near(t, "Offset(-1)", Offset(p, -1), 123, 0)
	if p.At(-1) != p.Start {
		t.Errorf("At(-1) = %+v", p.At(-1))
	}
	// No jumps at phase edges; speed never negative before the snap.
	const eps = 1e-7
	for _, g := range p.Segments[1:] {
		near(t, "edge "+g.Phase.String(), Offset(p, g.Start-eps), Offset(p, g.Start), 1e-3)
	}
	prev := Offset(p, 0)
	for k := 1; k <= 1000; k++ {
		tt := p.Segments[3].Start * float64(k) / 1000
		o := Offset(p, tt)
		if o < prev-1e-9 {
			t.Fatalf("offset goes down at %v: %v < %v", tt, o, prev)
		}
		prev = o
	}
}

func TestPhaseAt(t *testing.T) {
	m, l := defaults()
	p := Roll(m, l, State{}, nil)
	cases := []struct {
		t    float64
		want Phase
	}{
		{-1, Accelerate}, {0, Accelerate}, {2.49, Accelerate}, {2.5, Rolling},
		{4.6, Decelerate}, {p.Duration - 0.1, Snap}, {p.Duration, Done}, {99, Done},
	}
	for _, c := range cases {
		if got := p.PhaseAt(c.t); got != c.want {
			t.Errorf("PhaseAt(%v) = %v, want %v", c.t, got, c.want)
		}
	}
	if (Plan{}).PhaseAt(0) != Done {
		t.Error("empty plan is not Done")
	}
	for ph, s := range map[Phase]string{Accelerate: "accelerate", Rolling: "rolling", Decelerate: "decelerate", Snap: "snap", Done: "done"} {
		if ph.String() != s {
			t.Errorf("%d.String() = %q", ph, ph.String())
		}
	}
}

func TestRollVariants(t *testing.T) {
	m, l := defaults()

	t.Run("instant acceleration", func(t *testing.T) {
		m := m
		m.Acceleration = 0
		p := Roll(m, l, State{Speed: 5000}, nil)
		if p.Segments[0].Phase != Rolling || p.Segments[0].Speed != 2000 {
			t.Errorf("first segment %+v, want Rolling at 2000", p.Segments[0])
		}
	})
	t.Run("no rolling time", func(t *testing.T) {
		m := m
		m.EvenMoveTimer = 0
		p := Roll(m, l, State{}, nil)
		if len(p.Segments) != 3 || p.Segments[1].Phase != Decelerate {
			t.Errorf("segments %+v", p.Segments)
		}
	})
	t.Run("roll while rolling at speed", func(t *testing.T) {
		p := Roll(m, l, State{Offset: 500, Speed: 2000}, nil)
		if p.Segments[0].Phase != Rolling {
			t.Errorf("first phase %v, want Rolling", p.Segments[0].Phase)
		}
		near(t, "rolling", p.Segments[0].Duration, 2, 0)
	})
	t.Run("roll while decelerating", func(t *testing.T) {
		p := Roll(m, l, State{Offset: 500, Speed: 1200}, nil)
		near(t, "accelerate", p.Segments[0].Duration, 1, 1e-12)
		near(t, "start speed", p.Segments[0].Speed, 1200, 0)
	})
	t.Run("faster than move speed keeps its speed", func(t *testing.T) {
		p := Roll(m, l, State{Speed: 2500}, nil)
		if p.Segments[0].Phase != Rolling || p.Segments[0].Speed != 2500 {
			t.Errorf("first segment %+v", p.Segments[0])
		}
	})
	t.Run("zero deceleration still stops", func(t *testing.T) {
		m := m
		m.Deceleration = 0
		p := Roll(m, l, State{}, nil)
		near(t, "decelerate", p.Segments[2].Duration, 2000/config.DecelerationMin, 1e-9)
	})
	t.Run("all empty: no winner, no snap", func(t *testing.T) {
		p := Roll(m, l, State{}, func(int) bool { return false })
		if p.Winner != -1 || p.Segments[len(p.Segments)-1].Phase != Decelerate {
			t.Errorf("winner %d, segments %+v", p.Winner, p.Segments)
		}
	})
	t.Run("empty centre cell: snap to the next one", func(t *testing.T) {
		full := Roll(m, l, State{}, nil)
		p := Roll(m, l, State{}, func(i int) bool { return i != full.Winner })
		if p.Winner == full.Winner || p.Winner < 0 {
			t.Errorf("winner %d (full %d)", p.Winner, full.Winner)
		}
		near(t, "winner y", l.Y(p.Winner, p.Final), 0, 1e-9)
	})
}

func TestStop(t *testing.T) {
	m, l := defaults()
	p := Stop(m, l, State{Offset: 3000, Speed: 2000}, nil)
	if len(p.Segments) != 2 || p.Segments[0].Phase != Decelerate {
		t.Fatalf("segments %+v", p.Segments)
	}
	near(t, "decelerate", p.Segments[0].Duration, 2000.0/300, 1e-12)
	near(t, "winner y", l.Y(p.Winner, p.Final), 0, 1e-9)

	// From rest: only the snap (the repeated Stop quirk).
	r := Stop(m, l, State{Offset: p.Final}, nil)
	if len(r.Segments) != 1 || r.Segments[0].Phase != Snap || r.Winner != p.Winner {
		t.Errorf("stop at rest: %d %+v", r.Winner, r.Segments)
	}
	near(t, "snap speed at rest", r.Segments[0].Speed, 0, 1e-9)
	near(t, "final at rest", r.Final, p.Final, 1e-9)
	// From rest with nothing to pick: an empty plan.
	e := Stop(m, l, State{Offset: 7}, func(int) bool { return false })
	if len(e.Segments) != 0 || e.Final != 7 || e.Duration != 0 {
		t.Errorf("empty stop: %+v", e)
	}
}

// Every random config and start stops with the winner on the centre line.
func TestPlanStopsOnWinner(t *testing.T) {
	r := newLCG(7)
	for k := range 500 {
		c := config.Default()
		c.MoveSpeed = 1 + r.f()*9998
		c.Acceleration = r.f() * 9999
		c.EvenMoveTimer = r.f() * 10
		c.Deceleration = 1 + r.f()*9998
		c.CellHeight = 30 + r.f()*870
		c.CellGap = r.f() * 100
		f := 200 + r.f()*1400
		m, l := NewMotion(c), NewLayout(c, f)
		s := State{Offset: r.f() * 1e5, Speed: r.f() * c.MoveSpeed}
		p := Roll(m, l, s, nil)
		if p.Winner < 0 {
			t.Fatalf("case %d: no winner", k)
		}
		if y := l.Y(p.Winner, p.Final); math.Abs(y) > 1e-6*math.Max(1, p.Final) {
			t.Fatalf("case %d: winner y %v", k, y)
		}
		if d := math.Abs(p.Final - p.At(p.Segments[len(p.Segments)-1].Start).Offset); d > l.Step()/2+1e-6 {
			t.Fatalf("case %d: snap moved %v > step/2", k, d)
		}
	}
}

// lcg is a tiny deterministic generator for the property tests.
type lcg struct{ s uint64 }

func newLCG(seed uint64) *lcg { return &lcg{seed} }

func (r *lcg) f() float64 {
	r.s = r.s*6364136223846793005 + 1442695040888963407
	return float64(r.s>>11) / (1 << 53)
}
