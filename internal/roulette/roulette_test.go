package roulette

import (
	"encoding/json"
	"errors"
	"slices"
	"sync"
	"testing"
	"time"

	"rulka_wails/internal/config"
	"rulka_wails/internal/content"
	"rulka_wails/internal/fit"
	"rulka_wails/internal/random"
	"rulka_wails/internal/spin"
)

func listMode(mode config.RandomMode) config.Config {
	c := config.Default()
	c.RandomMode = mode
	return c
}

// spinToEnd spins and runs the plan to its end.
func spinToEnd(t *testing.T, s *Service, clk *fakeClock) State {
	t.Helper()
	if !s.Spin() {
		t.Fatal("Spin refused")
	}
	clk.AdvanceSec(s.State().Spin.Plan.Duration + 0.01)
	st := s.State()
	if st.Spinning {
		t.Fatal("still spinning after the plan")
	}
	checkInvariants(t, st)
	return st
}

func TestNewDefaults(t *testing.T) {
	s, _ := newTest(t, config.Default(), 0)
	st := s.State()
	if st.Field != (fit.Size{W: 1366, H: 1020}) {
		t.Errorf("Field = %+v", st.Field)
	}
	if st.Layout.Count != 5 || st.Config.CellHeight != 196 {
		t.Errorf("Count %d, height %v", st.Layout.Count, st.Config.CellHeight)
	}
	if len(st.Strip.Cells) != 6 || st.Strip.First != 0 || st.Strip.Gen != 1 {
		t.Errorf("strip = %+v", st.Strip)
	}
	for _, c := range st.Strip.Cells {
		if c.Item != 0 || c.Odd || c.Open {
			t.Errorf("cell %+v, want empty", c)
		}
	}
	if st.Strip.Touched != st.Layout.InitialTouched() {
		t.Errorf("Touched = %d", st.Strip.Touched)
	}
	if st.Spinning || st.Spin != nil || st.Rolling || st.Winner != nil || st.Loading {
		t.Errorf("idle flags wrong: %+v", st)
	}
	if st.Items == nil || st.Strip.Retained == nil {
		t.Error("nil slices in state")
	}
}

func TestNewNilClockAndRNG(t *testing.T) {
	s := New(Options{Config: config.Default()})
	if s.clock == nil || s.filler == nil {
		t.Fatal("defaults not set")
	}
	s.Close()
}

func TestFieldSize(t *testing.T) {
	c := config.Default()
	c.StartRotation = 90
	if got := FieldSize(c); got != (fit.Size{W: 1020, H: 1366}) {
		t.Errorf("90° = %+v", got)
	}
	c.FieldSize = config.ContentSize{Left: 800, Right: 800, Top: 10, Bottom: 10}
	if got := FieldSize(c); got.W != 0 || got.H != 1366 {
		t.Errorf("wide padding = %+v", got)
	}
}

func TestNewRecountsRotated(t *testing.T) {
	c := config.Default()
	c.StartRotation = 90
	s, _ := newTest(t, c, 0)
	st := s.State()
	if st.Config.CellHeight != 187 || st.Layout.Count != 7 {
		t.Errorf("height %v count %d, want 187 and 7", st.Config.CellHeight, st.Layout.Count)
	}
}

func TestSpinAndWinner(t *testing.T) {
	s, clk := newTest(t, listMode(config.RandomList), 10)
	rec := &recorder{}
	s.Subscribe(rec)
	if !s.Spin() {
		t.Fatal("Spin refused")
	}
	st := s.State()
	if !st.Spinning || st.Spin == nil || st.Spin.Stop || !st.Rolling {
		t.Fatalf("spin state wrong: %+v", st)
	}
	p := st.Spin.Plan
	if p.Winner < 0 {
		t.Fatal("no winner planned")
	}
	if st.Spin.StartedAt != millis(clk.Now()) {
		t.Errorf("StartedAt = %v", st.Spin.StartedAt)
	}
	// RandomList with the identity permutation: cell i shows item i%10+1.
	for k, c := range st.Strip.Cells {
		if i := st.Strip.First + k; c.Item != i%10+1 {
			t.Fatalf("cell %d = %d, want %d", i, c.Item, i%10+1)
		}
	}
	// Every cell the plan reaches is known.
	if _, last := st.Layout.Range(planMax(p)); st.Strip.First+len(st.Strip.Cells)-1 < last {
		t.Fatal("plan reaches unassigned cells")
	}
	clk.AdvanceSec(p.Duration - 0.1)
	if !s.State().Spinning {
		t.Fatal("finished early")
	}
	clk.AdvanceSec(0.2)
	st = s.State()
	if st.Spinning || st.Rolling {
		t.Fatal("still spinning")
	}
	if !near(st.Strip.Offset, p.Final) || !near(st.Layout.Y(p.Winner, st.Strip.Offset), 0) {
		t.Errorf("offset %v, winner y %v", st.Strip.Offset, st.Layout.Y(p.Winner, st.Strip.Offset))
	}
	if st.Winner == nil || st.Winner.Cell != p.Winner || st.Winner.Item != p.Winner%10+1 {
		t.Errorf("Winner = %+v, plan %d", st.Winner, p.Winner)
	}
	if st.Strip.High < st.Strip.Offset || st.Strip.Touched != st.Layout.Touched(st.Strip.High) {
		t.Errorf("high %v touched %d", st.Strip.High, st.Strip.Touched)
	}
	if first, _ := st.Layout.Range(st.Strip.High); st.Strip.First != first {
		t.Errorf("not trimmed: first %d, want %d", st.Strip.First, first)
	}
	checkInvariants(t, st)
	if rec.len() != 2 || !rec.states[0].Spinning || rec.states[1].Spinning {
		t.Errorf("events: %d", rec.len())
	}
	if rec.states[1].Version <= rec.states[0].Version {
		t.Error("versions do not grow")
	}
}

func TestSpinIgnoredDuringSnap(t *testing.T) {
	s, clk := newTest(t, listMode(config.RandomList), 10)
	s.Spin()
	p := s.State().Spin.Plan
	clk.AdvanceSec(p.Duration - spin.SnapTime/2)
	if s.Spin() || s.Stop() {
		t.Error("Spin or Stop accepted during the snap")
	}
	clk.AdvanceSec(1)
	if s.State().Winner == nil {
		t.Error("no winner")
	}
}

func TestSpinWhileRolling(t *testing.T) {
	s, clk := newTest(t, listMode(config.RandomList), 10)
	s.Spin()
	old := s.State().Spin.Plan
	clk.AdvanceSec(3)
	want := old.At(3)
	if !s.Spin() {
		t.Fatal("re-roll refused")
	}
	st := s.State()
	p := st.Spin.Plan
	if !near(p.Start.Offset, want.Offset) || !near(p.Start.Speed, want.Speed) {
		t.Errorf("start %+v, want %+v", p.Start, want)
	}
	if !near(st.Strip.Offset, want.Offset) || !near(st.Strip.High, want.Offset) {
		t.Errorf("strip offset %v high %v", st.Strip.Offset, st.Strip.High)
	}
	if clk.pending() != 1 {
		t.Errorf("pending timers = %d", clk.pending())
	}
	clk.AdvanceSec(old.Duration - 3 + 0.01)
	if !s.State().Spinning {
		t.Error("old timer ended the new plan")
	}
	clk.AdvanceSec(p.Duration)
	if s.State().Winner == nil {
		t.Error("no winner")
	}
}

func TestStopFlow(t *testing.T) {
	s, clk := newTest(t, listMode(config.RandomList), 10)
	if s.Stop() {
		t.Fatal("Stop accepted at rest before any roll")
	}
	s.Spin()
	clk.AdvanceSec(1)
	if !s.Stop() {
		t.Fatal("Stop refused while rolling")
	}
	st := s.State()
	if !st.Spin.Stop || st.Spin.Plan.Segments[0].Phase != spin.Decelerate {
		t.Fatalf("stop plan = %+v", st.Spin)
	}
	if s.Stop() {
		t.Error("second Stop accepted during the stop")
	}
	clk.AdvanceSec(st.Spin.Plan.Duration + 0.01)
	st = s.State()
	if st.Spinning || st.Winner == nil || !st.Rolling {
		t.Fatalf("after stop: spinning %v winner %v rolling %v", st.Spinning, st.Winner, st.Rolling)
	}
	first := *st.Winner
	// Quirk: Stop at rest snaps and announces again.
	if !s.Stop() {
		t.Fatal("repeated Stop refused")
	}
	st = s.State()
	if p := st.Spin.Plan; len(p.Segments) != 1 || p.Segments[0].Phase != spin.Snap || p.Segments[0].Speed != 0 {
		t.Errorf("repeated stop plan = %+v", p)
	}
	clk.AdvanceSec(1)
	if w := s.State().Winner; w == nil || *w != first {
		t.Errorf("repeated winner %+v, want %+v", w, first)
	}
	// A full roll clears the quirk.
	spinToEnd(t, s, clk)
	if s.Stop() {
		t.Error("Stop accepted after a natural end")
	}
}

func TestEmptyListSpin(t *testing.T) {
	s, clk := newTest(t, config.Default(), 0)
	s.Spin()
	p := s.State().Spin.Plan
	if p.Winner != -1 || p.PhaseAt(p.Duration-0.01) == spin.Snap {
		t.Errorf("plan = %+v", p)
	}
	st := spinToEndFrom(t, s, clk, p)
	if st.Winner != nil {
		t.Errorf("Winner = %+v", st.Winner)
	}
}

func spinToEndFrom(t *testing.T, s *Service, clk *fakeClock, p spin.Plan) State {
	t.Helper()
	clk.AdvanceSec(p.Duration + 0.01)
	return s.State()
}

func TestRandomOnScreenUnique(t *testing.T) {
	clk := newClock()
	s := New(Options{Config: listMode(config.RandomOnScreen), Clock: clk, RNG: random.NewRNG(7)})
	s.mu.Lock()
	s.change(func() { s.setItems(s.register(fakeItems(20))) }, true)
	s.commit()
	for range 5 {
		st := spinToEnd(t, s, clk)
		ids := present(st)
		seen := map[int]bool{}
		for _, id := range ids {
			if id == 0 || seen[id] {
				t.Fatalf("present = %v: empty or repeated", ids)
			}
			seen[id] = true
		}
		if got := len(s.filler.Available()); got != 20-len(ids) {
			t.Fatalf("pool %d, want %d", got, 20-len(ids))
		}
	}
}

func TestRandomOnScreenShortList(t *testing.T) {
	s, clk := newTest(t, listMode(config.RandomOnScreen), 3)
	for range 3 {
		st := spinToEnd(t, s, clk)
		if st.Winner == nil || st.Winner.Item == 0 {
			t.Fatalf("Winner = %+v", st.Winner)
		}
		n := 0
		for _, id := range present(st) {
			if id != 0 {
				n++
			}
		}
		if n > 3 {
			t.Fatalf("%d filled cells from 3 items", n)
		}
	}
}

func TestDeleteWinner(t *testing.T) {
	s, clk := newTest(t, listMode(config.RandomList), 10)
	if _, ok := s.DeleteWinner(); !ok {
		// Cell 2 is at the centre after Fill and shows item 3.
		t.Fatal("DeleteWinner at rest after Fill refused")
	}
	st := spinToEnd(t, s, clk)
	before := present(st)
	w := *st.Winner
	e, ok := s.DeleteWinner()
	if !ok || e.ID != w.Item {
		t.Fatalf("DeleteWinner = %+v, %v; winner %+v", e, ok, w)
	}
	st = s.State()
	if len(st.Items) != 8 || slices.ContainsFunc(st.Items, func(x Entry) bool { return x.ID == e.ID }) {
		t.Errorf("items = %v", st.Items)
	}
	after := present(st)
	first, _ := st.Layout.Range(st.Strip.High)
	for k := range after {
		want := before[k]
		if first+k == w.Cell {
			want = 0
		}
		if after[k] != want {
			t.Errorf("cell %d = %d, want %d", first+k, after[k], want)
		}
	}
	if st.Winner != nil {
		t.Error("winner kept after delete")
	}
	if _, ok := s.DeleteWinner(); ok {
		t.Error("deleting an empty cell")
	}
	checkInvariants(t, st)
}

func TestDeleteWinnerSameName(t *testing.T) {
	s, _ := newTest(t, config.Default(), 0)
	items := []content.Item{
		{Name: "x", Path: "d1/x.png"}, {Name: "y", Path: "y.png"},
		{Name: "x", Path: "d2/x.png"}, {Name: "z", Path: "z.png"},
	}
	s.mu.Lock()
	s.change(func() { s.setItems(s.register(items)) }, true)
	idx, _ := s.layout.Central(0, nil)
	s.cell(idx).Item = s.items[2].ID
	s.commit()
	e, ok := s.DeleteWinner()
	if !ok || e.Path != "d2/x.png" {
		t.Fatalf("DeleteWinner = %+v, %v", e, ok)
	}
	var names []string
	for _, it := range s.State().Items {
		names = append(names, it.Name)
	}
	if !slices.Equal(names, []string{"y", "z"}) {
		t.Errorf("items = %v, want y z", names)
	}
}

func TestDeleteWinnerRetained(t *testing.T) {
	// FullRandom with Intn = 0: every cell shows item 1.
	s, clk := newTest(t, listMode(config.FullRandom), 4)
	st := spinToEnd(t, s, clk)
	e, ok := s.DeleteWinner()
	if !ok || e.ID != 1 {
		t.Fatalf("DeleteWinner = %+v", e)
	}
	st = s.State()
	if len(st.Strip.Retained) != 1 || st.Strip.Retained[0].ID != 1 {
		t.Errorf("Retained = %+v", st.Strip.Retained)
	}
	checkInvariants(t, st)
	// New cells come from the list without it.
	st = spinToEnd(t, s, clk)
	if st.Winner.Item != 2 {
		t.Errorf("winner item %d, want 2", st.Winner.Item)
	}
}

func TestDeleteWinnerDuringSpin(t *testing.T) {
	s, clk := newTest(t, listMode(config.RandomList), 10)
	s.Spin()
	clk.AdvanceSec(3)
	e, ok := s.DeleteWinner()
	if !ok {
		t.Fatal("DeleteWinner refused while spinning")
	}
	st := s.State()
	if !st.Spinning || len(st.Items) != 9 {
		t.Fatalf("spinning %v items %d", st.Spinning, len(st.Items))
	}
	p := st.Spin.Plan
	c := st.Strip.Cells[p.Winner-st.Strip.First]
	if c.Item == 0 {
		t.Error("replanned winner is empty")
	}
	st = spinToEndFrom(t, s, clk, p)
	if st.Winner == nil || st.Winner.Item == 0 || st.Winner.Item == e.ID {
		t.Errorf("Winner = %+v, deleted %d", st.Winner, e.ID)
	}
	checkInvariants(t, st)
}

func TestClearDuringSpin(t *testing.T) {
	s, clk := newTest(t, listMode(config.RandomList), 10)
	s.Spin()
	clk.AdvanceSec(1)
	s.Clear()
	st := s.State()
	if len(st.Items) != 0 || st.Spin.Plan.Winner != -1 {
		t.Fatalf("items %d, winner %d", len(st.Items), st.Spin.Plan.Winner)
	}
	for _, id := range presentAt(st, clk) {
		if id != 0 {
			t.Fatalf("present cell shows %d after Clear", id)
		}
	}
	st = spinToEndFrom(t, s, clk, st.Spin.Plan)
	if st.Winner != nil || st.Spinning {
		t.Errorf("Winner = %+v", st.Winner)
	}
	if len(s.byID) != 0 {
		t.Errorf("entries not pruned: %d", len(s.byID))
	}
}

// presentAt is the present cells of a spinning state at the clock's time.
func presentAt(st State, clk *fakeClock) []int {
	t := clk.Now().Sub(time.UnixMicro(int64(st.Spin.StartedAt * 1000))).Seconds()
	p := st.Spin.Plan
	h := max(st.Strip.High, p.At(min(t, prefixEnd(p))).Offset, p.At(t).Offset)
	first, last := st.Layout.Range(h)
	var out []int
	for i := first; i <= last; i++ {
		out = append(out, st.Strip.Cells[i-st.Strip.First].Item)
	}
	return out
}

func TestChangeDuringSnapKeepsWinner(t *testing.T) {
	s, clk := newTest(t, listMode(config.RandomList), 10)
	s.Spin()
	p := s.State().Spin.Plan
	clk.AdvanceSec(p.Duration - 0.2)
	s.Clear()
	if got := s.State().Spin.Plan; got.Winner != p.Winner || got.Duration != p.Duration {
		t.Errorf("plan changed in the snap: %+v", got)
	}
	clk.AdvanceSec(1)
	if w := s.State().Winner; w == nil || w.Cell != p.Winner || w.Item != 0 {
		t.Errorf("Winner = %+v", w)
	}
}

func TestRemoveAndRegenerate(t *testing.T) {
	s, _ := newTest(t, listMode(config.RandomList), 5)
	if err := s.Remove(-1); !errors.Is(err, content.ErrIndex) {
		t.Errorf("Remove(-1) = %v", err)
	}
	if err := s.Remove(5); !errors.Is(err, content.ErrIndex) {
		t.Errorf("Remove(5) = %v", err)
	}
	if err := s.Remove(0); err != nil {
		t.Fatal(err)
	}
	st := s.State()
	if len(st.Items) != 4 || st.Items[0].ID != 2 {
		t.Errorf("items = %+v", st.Items)
	}
	// FillPresent from the new list: 2 3 4 5 2 3.
	if got := present(st); !slices.Equal(got, []int{2, 3, 4, 5, 2, 3}) {
		t.Errorf("present = %v", got)
	}
	s.Regenerate()
	if got := present(s.State()); !slices.Equal(got, []int{2, 3, 4, 5, 2, 3}) {
		t.Errorf("after Regenerate = %v", got)
	}
}

func TestLoadBusy(t *testing.T) {
	s, _ := newTest(t, config.Default(), 0)
	s.loading = true
	if _, err := s.LoadFolder(t.TempDir()); !errors.Is(err, ErrBusy) {
		t.Errorf("LoadFolder = %v", err)
	}
	if err := s.LoadFile("x.png"); !errors.Is(err, ErrBusy) {
		t.Errorf("LoadFile = %v", err)
	}
}

func TestLoadError(t *testing.T) {
	s, _ := newTest(t, listMode(config.RandomList), 5)
	saved := 0
	s.saveContent = func(content.State) error { saved++; return nil }
	if err := s.LoadFile("missing.gif"); err == nil {
		t.Fatal("want error")
	}
	st := s.State()
	if len(st.Items) != 0 || st.Loading || saved != 0 {
		t.Errorf("items %d loading %v saved %d", len(st.Items), st.Loading, saved)
	}
	for _, id := range present(st) {
		if id != 0 {
			t.Fatal("cells not emptied by a failed load")
		}
	}
}

func TestUpdateConfigGeometry(t *testing.T) {
	s, clk := newTest(t, listMode(config.RandomList), 10)
	var saved []config.Config
	s.saveConfig = func(c config.Config) error { saved = append(saved, c); return nil }
	s.Spin()
	clk.AdvanceSec(1)
	c := s.State().Config
	c.CellHeight = 100
	s.UpdateConfig(c)
	st := s.State()
	if st.Spinning || st.Rolling || st.Strip.Gen != 2 || st.Strip.Offset != 0 || st.Layout.CellHeight != 100 {
		t.Errorf("rebuild: %+v", st.Strip)
	}
	if st.Layout.Count != 9 || len(st.Strip.Cells) != 10 {
		t.Errorf("count %d cells %d", st.Layout.Count, len(st.Strip.Cells))
	}
	if clk.pending() != 0 {
		t.Error("timer left armed")
	}
	if len(saved) != 0 {
		t.Error("UpdateConfig saved the config")
	}
	if err := s.SaveConfig(); err != nil || len(saved) != 1 || saved[0].CellHeight != 100 {
		t.Errorf("SaveConfig: %v, saved %d", err, len(saved))
	}
}

func TestUpdateConfigWidthHalts(t *testing.T) {
	s, clk := newTest(t, listMode(config.RandomList), 10)
	s.Spin()
	p := s.State().Spin.Plan
	clk.AdvanceSec(2)
	c := s.State().Config
	c.CellWidth = 500
	s.UpdateConfig(c)
	st := s.State()
	if st.Spinning || st.Strip.Gen != 1 || !near(st.Strip.Offset, p.At(2).Offset) {
		t.Errorf("halt: spinning %v gen %d offset %v", st.Spinning, st.Strip.Gen, st.Strip.Offset)
	}
	checkInvariants(t, st)
	// The lookahead cells stay; a new spin continues the same stream.
	st = spinToEnd(t, s, clk)
	if st.Winner == nil || st.Winner.Item != st.Winner.Cell%10+1 {
		t.Errorf("Winner = %+v", st.Winner)
	}
}

func TestUpdateConfigModeAndMotion(t *testing.T) {
	s, clk := newTest(t, listMode(config.RandomList), 10)
	spinToEnd(t, s, clk)
	before := present(s.State())
	c := s.State().Config
	c.RandomMode = config.CycledRandomList
	s.UpdateConfig(c)
	if got := present(s.State()); slices.Equal(got, before) || got[0] != 1 {
		t.Errorf("mode change: %v -> %v", before, got)
	}
	s.Spin()
	p := s.State().Spin.Plan
	c = s.State().Config
	c.MoveSpeed = 100
	c.ImageParameters.ImageFill = config.FillFull
	s.UpdateConfig(c)
	st := s.State()
	if !st.Spinning || st.Spin.Plan.Duration != p.Duration || st.Config.MoveSpeed != 100 {
		t.Error("motion change touched the running plan")
	}
}

func TestRotateAndCellCount(t *testing.T) {
	s, _ := newTest(t, config.Default(), 0)
	s.Rotate()
	st := s.State()
	if st.Config.StartRotation != 90 || st.Config.CellHeight != 187 || st.Layout.Count != 7 || st.Field.H != 1366 {
		t.Errorf("90°: rot %v height %v count %d field %+v", st.Config.StartRotation, st.Config.CellHeight, st.Layout.Count, st.Field)
	}
	for range 3 {
		s.Rotate()
	}
	st = s.State()
	if st.Config.StartRotation != 0 || st.Config.CellHeight != 196 || st.Strip.Gen != 5 {
		t.Errorf("360°: rot %v height %v gen %d", st.Config.StartRotation, st.Config.CellHeight, st.Strip.Gen)
	}
	s.SetCellCount(3)
	if st = s.State(); st.Config.CellHeight != 333 || st.Layout.Count != 3 {
		t.Errorf("3 cells: height %v count %d", st.Config.CellHeight, st.Layout.Count)
	}
	c := st.Config
	c.FieldSize.Top = 110
	s.UpdateConfig(c)
	// round(920 / 343) = 3 cells: height round((920 − 20) / 3) = 300.
	if st = s.State(); st.Config.CellHeight != 300 || st.Field.H != 920 {
		t.Errorf("field: height %v field %+v", st.Config.CellHeight, st.Field)
	}
}

func TestSaveConfigError(t *testing.T) {
	s, _ := newTest(t, config.Default(), 0)
	boom := errors.New("boom")
	s.saveConfig = func(config.Config) error { return boom }
	if err := s.SaveConfig(); !errors.Is(err, boom) {
		t.Errorf("err = %v", err)
	}
	s.saveConfig = nil
	if err := s.SaveConfig(); err != nil {
		t.Errorf("no saver: %v", err)
	}
}

func TestAlternateParity(t *testing.T) {
	c := listMode(config.RandomList)
	c.CellMode = config.CellAlternate
	s, clk := newTest(t, c, 10)
	st := s.State()
	for i, cell := range st.Strip.Cells {
		if cell.Odd != (i%2 == 0) {
			t.Fatalf("cell %d odd %v", i, cell.Odd)
		}
	}
	// Spawns after Fill keep alternating.
	st = spinToEnd(t, s, clk)
	for k := 1; k < len(st.Strip.Cells); k++ {
		if st.Strip.Cells[k].Odd == st.Strip.Cells[k-1].Odd {
			t.Fatalf("cells %d and %d same parity", k-1, k)
		}
	}
	// DeleteWinner keeps the counter; the next spawn continues it.
	last := st.Strip.First + len(st.Strip.Cells) - 1
	lastOdd := st.Strip.Cells[len(st.Strip.Cells)-1].Odd
	s.DeleteWinner()
	s.Spin()
	st = s.State()
	if got := st.Strip.Cells[last+1-st.Strip.First].Odd; got == lastOdd {
		t.Errorf("after DeleteWinner next odd %v, last %v", got, lastOdd)
	}
	clk.AdvanceSec(st.Spin.Plan.Duration + 1)
	// FillPresent resets the counter: the next spawn is odd.
	st = s.State()
	last = st.Strip.First + len(st.Strip.Cells) - 1
	s.Regenerate()
	s.Spin()
	st = s.State()
	if !st.Strip.Cells[last+1-st.Strip.First].Odd {
		t.Error("after FillPresent the next cell is not odd")
	}
}

func TestRewindColorBeforeMark(t *testing.T) {
	c := listMode(config.RandomList)
	c.CellMode = config.CellAlternate
	s, _ := newTest(t, c, 10)
	// FillPresent ran after cell 5 spawned, so a rewind there gives 0.
	s.mu.Lock()
	s.color = 1
	s.rewind(s.high)
	got := s.color
	s.mu.Unlock()
	if got != 0 {
		t.Errorf("color = %d, want 0", got)
	}
}

func TestClosedCover(t *testing.T) {
	c := listMode(config.RandomList)
	s, clk := newTest(t, c, 10)
	if s.ToggleCover(2) {
		t.Error("ToggleCover outside Closed mode")
	}
	c.CellMode = config.CellClosed
	s.UpdateConfig(c)
	if s.ToggleCover(99) {
		t.Error("ToggleCover on a missing cell")
	}
	if !s.ToggleCover(1) || !s.State().Strip.Cells[1].Open {
		t.Error("cell 1 not open")
	}
	st := spinToEnd(t, s, clk)
	if !st.Strip.Cells[st.Winner.Cell-st.Strip.First].Open {
		t.Error("winner not uncovered")
	}
}

func TestStaleFinishAndClose(t *testing.T) {
	s, clk := newTest(t, listMode(config.RandomList), 10)
	s.Spin()
	s.mu.Lock()
	tok := s.token
	s.mu.Unlock()
	clk.AdvanceSec(1)
	s.Spin()
	s.finish(tok)
	if !s.State().Spinning {
		t.Fatal("stale timer ended the spin")
	}
	s.Close()
	clk.AdvanceSec(100)
	if !s.State().Spinning {
		t.Error("closed service still finished")
	}
}

func TestStreamMatchesRange(t *testing.T) {
	for _, mode := range []config.RandomMode{config.FullRandom, config.RandomOnScreen} {
		c := listMode(mode)
		c.CellGap = 3
		s, _ := newTest(t, c, 7)
		s.mu.Lock()
		for k := range 400 {
			off := float64(k) * 37.3
			if k%3 == 0 {
				_, last := s.layout.Range(off)
				s.ensure(last)
			}
			s.advance(off)
			first, last := s.layout.Range(off)
			if s.spawned != last || s.disposed != first-1 {
				s.mu.Unlock()
				t.Fatalf("mode %d off %v: spawned %d disposed %d, range %d..%d", mode, off, s.spawned, s.disposed, first, last)
			}
		}
		s.mu.Unlock()
	}
}

func TestSubscribers(t *testing.T) {
	s, _ := newTest(t, config.Default(), 3)
	var got []uint64
	var mu sync.Mutex
	cancel := s.Subscribe(Func(func(st State) {
		mu.Lock()
		got = append(got, st.Version)
		mu.Unlock()
	}))
	rec := &recorder{}
	s.Subscribe(rec)
	var wg sync.WaitGroup
	for g := range 8 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for k := range 20 {
				switch (g + k) % 4 {
				case 0:
					s.Regenerate()
				case 1:
					s.State()
				case 2:
					s.Spin()
				default:
					s.Stop()
				}
			}
		}()
	}
	wg.Wait()
	mu.Lock()
	n := len(got)
	for i := 1; i < n; i++ {
		if got[i] <= got[i-1] {
			t.Fatalf("event %d version %d after %d", i, got[i], got[i-1])
		}
	}
	mu.Unlock()
	if n == 0 || rec.len() != n {
		t.Errorf("events %d, recorder %d", n, rec.len())
	}
	cancel()
	s.Regenerate()
	mu.Lock()
	if len(got) != n {
		t.Error("cancelled subscriber still called")
	}
	mu.Unlock()
	if rec.len() != n+1 {
		t.Error("other subscriber missed the event")
	}
	s.Close()
}

func TestStateJSON(t *testing.T) {
	s, clk := newTest(t, listMode(config.RandomList), 2)
	s.Spin()
	_ = clk
	data, err := json.Marshal(s.State())
	if err != nil {
		t.Fatal(err)
	}
	var m map[string]any
	if err := json.Unmarshal(data, &m); err != nil {
		t.Fatal(err)
	}
	for _, k := range []string{"version", "at", "items", "lastFolder", "loading", "config", "field", "layout", "strip", "spinning", "spin", "rolling", "winner"} {
		if _, ok := m[k]; !ok {
			t.Errorf("missing key %q", k)
		}
	}
	strip := m["strip"].(map[string]any)
	for _, k := range []string{"gen", "offset", "high", "touched", "first", "cells", "retained"} {
		if _, ok := strip[k]; !ok {
			t.Errorf("missing strip key %q", k)
		}
	}
	cell := strip["cells"].([]any)[0].(map[string]any)
	if len(cell) != 3 || cell["item"] == nil {
		t.Errorf("cell = %v", cell)
	}
	item := m["items"].([]any)[0].(map[string]any)
	for _, k := range []string{"id", "name", "path", "width", "height"} {
		if _, ok := item[k]; !ok {
			t.Errorf("missing item key %q", k)
		}
	}
	sp := m["spin"].(map[string]any)
	if _, ok := sp["plan"].(map[string]any)["segments"]; !ok || sp["startedAt"] == nil {
		t.Errorf("spin = %v", sp)
	}
}

func TestSystemClock(t *testing.T) {
	c := SystemClock()
	if c.Now().IsZero() {
		t.Error("zero time")
	}
	done := make(chan struct{})
	c.AfterFunc(time.Millisecond, func() { close(done) })
	select {
	case <-done:
	case <-time.After(5 * time.Second):
		t.Fatal("AfterFunc did not fire")
	}
	if c.AfterFunc(time.Hour, func() {}).Stop() != true {
		t.Error("Stop of a pending timer")
	}
}

func TestPlanMaxSnapDown(t *testing.T) {
	p := spin.Plan{
		Start:    spin.State{Offset: 10},
		Segments: []spin.Segment{{Phase: spin.Snap, Start: 0, Duration: 0.5, Offset: 10, Speed: -4}},
		Final:    8,
		Duration: 0.5,
	}
	if planMax(p) != 10 || prefixEnd(p) != 0 {
		t.Errorf("planMax %v prefixEnd %v", planMax(p), prefixEnd(p))
	}
}

func TestEntry(t *testing.T) {
	s, _ := newTest(t, config.Default(), 3)
	e, ok := s.Entry(2)
	if !ok || e.ID != 2 || e.Name != "a1" {
		t.Fatalf("Entry(2) = %+v, %v", e, ok)
	}
	if _, ok := s.Entry(0); ok {
		t.Error("Entry(0) found")
	}
	s.Clear()
	if _, ok := s.Entry(2); ok {
		t.Error("Entry(2) kept after Clear")
	}
}

func TestUnsavedFlag(t *testing.T) {
	s, _ := newTest(t, config.Default(), 3)
	var saved []config.Config
	s.saveConfig = func(c config.Config) error { saved = append(saved, c); return nil }
	rec := &recorder{}
	defer s.Subscribe(rec)()
	if s.State().Unsaved {
		t.Fatal("unsaved at start")
	}

	// Same config, Regenerate and SetCellCount to the current count: no change.
	st := s.State()
	s.UpdateConfig(st.Config)
	s.Regenerate()
	s.SetCellCount(st.Layout.Count)
	if s.State().Unsaved {
		t.Fatal("unsaved without a config change")
	}

	// Saving with nothing to save sends no event.
	n := rec.len()
	if err := s.SaveConfig(); err != nil || rec.len() != n {
		t.Fatalf("idle save: err %v events %d → %d", err, n, rec.len())
	}

	c := st.Config
	c.MoveSpeed = 1234
	s.UpdateConfig(c)
	if !s.State().Unsaved || !rec.last().Unsaved {
		t.Fatal("speed change not unsaved")
	}
	// Back to the old value: still unsaved, as in Rulka.
	s.UpdateConfig(st.Config)
	if !s.State().Unsaved {
		t.Fatal("reverting cleared unsaved")
	}

	n = rec.len()
	if err := s.SaveConfig(); err != nil {
		t.Fatal(err)
	}
	if s.State().Unsaved || rec.len() != n+1 || rec.last().Unsaved {
		t.Fatalf("after save: unsaved %v events %d → %d", s.State().Unsaved, n, rec.len())
	}
	if saved[len(saved)-1].MoveSpeed != st.Config.MoveSpeed {
		t.Errorf("saved speed %v", saved[len(saved)-1].MoveSpeed)
	}

	s.Rotate()
	if !s.State().Unsaved {
		t.Fatal("rotate not unsaved")
	}
	s.saveConfig = func(config.Config) error { return errors.New("disk full") }
	if err := s.SaveConfig(); err == nil || !s.State().Unsaved {
		t.Fatalf("failed save: err %v unsaved %v", err, s.State().Unsaved)
	}
	s.saveConfig = func(config.Config) error { return nil }
	_ = s.SaveConfig()
	s.SetCellCount(3)
	if !s.State().Unsaved {
		t.Fatal("cell count change not unsaved")
	}
}
