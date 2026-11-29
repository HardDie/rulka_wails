package roulette

import (
	"rulka_wails/internal/config"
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
	s.color, s.colorMark = 0, -1
	s.winner = nil
	s.filler.Reset()
	for range s.layout.Count + 1 {
		s.spawn()
	}
}

// spawn is SpawnCell for the next cell: sprite, then content.
func (s *Service) spawn() {
	c := Cell{}
	if s.cfg.CellMode == config.CellAlternate {
		c.Odd = s.color == 0
		s.color = (s.color + 1) % 2
	}
	c.Item = s.next()
	s.cells = append(s.cells, c)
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
func (s *Service) rewind(high float64) {
	s.advance(high)
	first, last := s.layout.Range(high)
	if last < s.spawned {
		s.cells = s.cells[:last-s.base+1]
		s.spawned = last
	}
	s.disposed = first - 1
	// Roulette.colorIndex as it was after cell `last` spawned.
	s.color = 0
	if c := s.cell(last); c != nil && last > s.colorMark && c.Odd {
		s.color = 1
	}
}

// fillPresent is Roulette.FillPresent: new content for every present cell.
func (s *Service) fillPresent(high float64) {
	s.color = 0
	s.colorMark = s.spawned
	first, last := s.layout.Range(high)
	for i := max(first, s.base); i <= last; i++ {
		s.cell(i).Item = s.next()
	}
}

// trim forgets cells disposed at offset high.
func (s *Service) trim(high float64) {
	first, _ := s.layout.Range(high)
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
