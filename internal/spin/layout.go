package spin

import (
	"math"

	"rulka_wails/internal/config"
)

// Layout is the strip geometry of Roulette.CalculateCellParameters and Fill.
//
// Cells are numbered from 0, the top cell spawned by Fill. Cell i sits at
// y = Top − i·Step + offset, where offset is how far the strip has moved
// up since Fill. Up is positive and 0 is the centre line.
type Layout struct {
	// CellHeight is RouletteConfig.CellHeight: the raw height, at least 30.
	CellHeight float64 `json:"cellHeight"`
	// RawCellHeight is RouletteConfig.cellHeight; Fill and the arrow line use it.
	RawCellHeight float64 `json:"rawCellHeight"`
	Gap           float64 `json:"gap"`
	// Field is the cell area height (1020 at defaults).
	Field float64 `json:"field"`
	// Count is RouletteConfig.CellsCount; Fill spawns Count + 1 cells.
	Count int `json:"count"`
}

// NewLayout reads the strip geometry from c for a cell area of field px.
func NewLayout(c config.Config, field float64) Layout {
	return Layout{
		CellHeight:    c.EffectiveCellHeight(),
		RawCellHeight: c.CellHeight,
		Gap:           c.CellGap,
		Field:         field,
		Count:         c.CellsCount(field),
	}
}

// Step is betweenCellDistance: one cell plus one gap.
func (l Layout) Step() float64 { return l.CellHeight + l.Gap }

// Border is borders.y; borders.x is −Border.
func (l Layout) Border() float64 { return l.Field/2 + l.CellHeight/2 + l.Gap }

// Top is the y of cell 0 at Fill: borders.y − cellHeight − cellGap.
func (l Layout) Top() float64 { return l.Border() - l.RawCellHeight - l.Gap }

// SpawnY is spawnPosition: borders.x + CellHeight + cellGap.
func (l Layout) SpawnY() float64 { return -l.Border() + l.Step() }

// DisposeY is the |y| beyond which MoveCells removes a cell.
func (l Layout) DisposeY() float64 { return l.Border() + l.CellHeight/2 + l.Gap + 5 }

// ImpactY is arrowImpactPoint.y: cellHeight/2 + cellGap.
func (l Layout) ImpactY() float64 { return l.RawCellHeight/2 + l.Gap }

// Y is the y of cell i when the strip is at offset.
func (l Layout) Y(i int, offset float64) float64 {
	return l.Top() - float64(i)*l.Step() + offset
}

// Range is the first and last cell on the strip at offset.
//
// Cells above DisposeY are gone; new cells are spawned below until the
// last one is at or below SpawnY. The strip mostly moves up, so offset
// should be the highest offset since Fill; a short move down (the winner
// snap) only shifts cells far outside the field.
func (l Layout) Range(offset float64) (first, last int) {
	s := l.Step()
	first = max(0, int(math.Ceil((l.Top()+offset-l.DisposeY())/s)))
	last = max(l.Count, int(math.Ceil((l.Top()+offset-l.SpawnY())/s)))
	return first, last
}

// Central is Roulette.Central at offset.
//
// It picks the cell with the smallest |y| among cells below the centre or
// less than one Step above it, and closer than 1000 px. has reports
// whether a cell has content; nil means every cell has. A tie goes to the
// upper cell (lower index). ok is false when no cell qualifies.
func (l Layout) Central(offset float64, has func(int) bool) (index int, ok bool) {
	best := 1000.0
	first, last := l.Range(offset)
	for i := first; i <= last; i++ {
		y := l.Y(i, offset)
		d := math.Abs(y)
		if (y < 0 || d < l.Step()) && d < best && (has == nil || has(i)) {
			best, index, ok = d, i, true
		}
	}
	if !ok {
		index = -1
	}
	return index, ok
}

// Touched is the last cell above the arrow line at offset, or −1.
func (l Layout) Touched(offset float64) int {
	return int(math.Ceil((l.Top()+offset-l.ImpactY())/l.Step())) - 1
}

// InitialTouched is the last cell Fill marks as touched, or −1.
//
// Fill marks cells 0 … Count/2 − 2. Quirk: cells above the arrow line past
// that one are not marked, so they tick on the first moving frame.
func (l Layout) InitialTouched() int { return max(-1, l.Count/2-2) }

// Ticks is CheckArrowsTouch for one frame.
//
// prev is the last touched cell before the frame. It returns the new last
// touched cell and how many cells crossed the arrow line: each one
// triggers both arrows. A cell ticks once, so moving down and up again
// does not tick.
func (l Layout) Ticks(prev int, offset float64) (last, n int) {
	last = max(prev, l.Touched(offset))
	return last, last - prev
}
