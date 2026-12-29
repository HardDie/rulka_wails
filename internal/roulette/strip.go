package roulette

import (
	"math"

	"rulka_wails/internal/config"
	"rulka_wails/internal/fit"
	"rulka_wails/internal/spin"
)

// The strip is Rulka's cell list as a stream of events in offset order.
//
// Fill spawns cells 0 … Count. Then, as the offset grows, cell i (> Count)
// spawns at spawnAt(i) and cell j is disposed at disposeAt(j). A tie goes
// to the spawn, as CheckForSpawn runs before the dispose loop in MoveCells.
// The order depends only on the offset, never on time, so Go can assign
// content to every cell a plan will reach when the plan starts.
//
// Cursors: s.spawned and s.disposed are the last processed events. They
// may run ahead of the strip (a plan was cut short); the present cells
// are always layout.Range(high).

// spawnAt is the offset past which cell i (> Count) is spawned.
func (s *Service) spawnAt(i int) float64 {
	l := s.layout
	return l.SpawnY() - l.Top() + float64(i-1)*l.Step()
}

// disposeAt is the offset past which cell j is disposed.
func (s *Service) disposeAt(j int) float64 {
	l := s.layout
	return l.DisposeY() - l.Top() + float64(j)*l.Step()
}

// cell is cell i, or nil if it is not in the list.
func (s *Service) cell(i int) *Cell {
	if i < s.base || i > s.spawned {
		return nil
	}
	return &s.cells[i-s.base]
}

// fill is Roulette.Fill on a new geometry: a fresh strip at offset 0.
func (s *Service) fill() {
	s.halt()
	s.field = FieldSize(s.cfg)
	s.layout = spin.NewLayout(s.cfg, s.field.H)
	s.gen++
	s.offset, s.high = 0, 0
	s.touched = s.layout.InitialTouched()
	s.base, s.cells = 0, nil
	s.spawned, s.disposed = -1, -1
	s.winner = nil
	s.filler.Reset()
	for range s.layout.Count + 1 {
		s.spawn()
	}
	if n := s.sideCells(); n > 0 {
		s.base, s.cells = -n, append(make([]Cell, n), s.cells...)
		s.fillBefore(0)
	}
}

// sideCells is how many extra cells a sideways strip keeps past each end
// to cover SideMargin (ADR 025); 0 when the strip is vertical.
func (s *Service) sideCells() int {
	if !fit.Sideways(s.cfg.StartRotation) {
		return 0
	}
	l := s.layout
	return int(math.Ceil((SideMargin+l.CellHeight)/l.Step())) + 1
}

// spawnAhead spawns the side cells past the last one the strip reaches.
// Events keep their offset order, so each cell already has the content
// it will show when it moves into the field.
func (s *Service) spawnAhead() {
	n := s.sideCells()
	if n == 0 {
		return
	}
	high := s.high
	if s.plan != nil {
		high = max(high, planMax(*s.plan))
	}
	_, last := s.layout.Range(high)
	s.ensure(last + n)
}

// fillBefore gives new content to the side cells before cell first.
// They only decorate the wide OBS page, so they draw from their own RNG
// and leave the filler, and with it the app window's cells, alone.
func (s *Service) fillBefore(first int) {
	from := max(s.base, first-s.sideCells())
	for i := from; i < first; i++ {
		s.cell(i).Item = 0
	}
	for i := from; i < first; i++ {
		s.cell(i).Item = s.sideItem()
	}
}

// sideItem is a random list entry, one no cell shows if there is any.
func (s *Service) sideItem() int {
	if len(s.items) == 0 {
		return 0
	}
	shown := make(map[int]bool, len(s.cells))
	for _, c := range s.cells {
		shown[c.Item] = true
	}
	free := make([]int, 0, len(s.items))
	for _, e := range s.items {
		if !shown[e.ID] {
			free = append(free, e.ID)
		}
	}
	if len(free) == 0 {
		return s.items[s.side.Intn(len(s.items))].ID
	}
	return free[s.side.Intn(len(free))]
}

// spawn is SpawnCell for the next cell: its content.
// The Alternate sprite counter is gone with the mode (ADR 017).
func (s *Service) spawn() {
	s.cells = append(s.cells, Cell{Item: s.next()})
	s.spawned++
}

// next draws the content of a new cell; 0 if the pool is empty.
func (s *Service) next() int {
	it, ok := s.filler.Next(s.cfg.RandomMode)
	if !ok {
		return 0
	}
	return s.byPath[it.Path]
}

// dispose is DisposeCell for the next cell.
// In RandomOnScreen its content goes back to the pool; an empty cell
// gives nothing back (Rulka throws there; nothing visible changes).
func (s *Service) dispose() {
	s.disposed++
	if s.cfg.RandomMode != config.RandomOnScreen {
		return
	}
	if c := s.cell(s.disposed); c != nil && c.Item != 0 {
		s.filler.Return(s.byID[c.Item].Item)
	}
}

// advance processes events until the strip reaches offset to.
func (s *Service) advance(to float64) {
	first, last := s.layout.Range(to)
	for s.spawned < last || s.disposed < first-1 {
		needDispose := s.disposed < first-1
		if s.spawned < last && (!needDispose || s.spawnAt(s.spawned+1) <= s.disposeAt(s.disposed+1)) {
			s.spawn()
		} else {
			s.dispose()
		}
	}
}

// ensure processes events until cell i is spawned.
func (s *Service) ensure(i int) {
	for s.spawned < i {
		if s.disposeAt(s.disposed+1) < s.spawnAt(s.spawned+1) {
			s.dispose()
		} else {
			s.spawn()
		}
	}
}

// has reports whether cell i has content, spawning it if needed.
// It is the `has` of spin.Roll and spin.Stop.
func (s *Service) has(i int) bool {
	s.ensure(i)
	c := s.cell(i)
	return c != nil && c.Item != 0
}

// rewind drops events past offset high: cells not yet spawned there
// are forgotten, cells disposed past it are present again. The caller
// resets the filler next, so the pool needs no undo.
// ahead is how many cells past the last present one stay.
func (s *Service) rewind(high float64, ahead int) {
	s.advance(high)
	first, last := s.layout.Range(high)
	last += ahead
	if last < s.spawned {
		s.cells = s.cells[:last-s.base+1]
		s.spawned = last
	}
	s.disposed = first - 1
}

// fillPresent is Roulette.FillPresent: new content for every present cell.
func (s *Service) fillPresent(high float64) {
	first, last := s.layout.Range(high)
	for i := max(first, s.base); i <= last; i++ {
		s.cell(i).Item = s.next()
	}
	s.fillBefore(first)
}

// refillRemoved gives new content to side cells past the present ones
// that show an entry no longer in the list: Rulka would not spawn it.
func (s *Service) refillRemoved(high float64) {
	in := make(map[int]bool, len(s.items))
	for _, e := range s.items {
		in[e.ID] = true
	}
	_, last := s.layout.Range(high)
	for i := last + 1; i <= s.spawned; i++ {
		if c := s.cell(i); c.Item != 0 && !in[c.Item] {
			c.Item = s.next()
		}
	}
}

// trim forgets cells disposed at offset high, past the side cells.
func (s *Service) trim(high float64) {
	if len(s.cells) == 0 {
		// Before the first fill the layout is zero: Range and sideCells
		// would convert NaN and Inf to int, which differs per CPU.
		return
	}
	first, _ := s.layout.Range(high)
	first -= s.sideCells()
	if first > s.base {
		n := min(first, s.spawned+1) - s.base
		s.cells = append([]Cell(nil), s.cells[n:]...)
		s.base += n
	}
}

// markTouched moves the arrow mark to the highest offset.
// A strip that never moved keeps Fill's marks (the first-frame tick quirk).
func (s *Service) markTouched() {
	if s.high > 0 {
		s.touched = max(s.touched, s.layout.Touched(s.high))
	}
}
