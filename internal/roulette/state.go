package roulette

import (
	"slices"

	"rulka_wails/internal/autoroll"
	"rulka_wails/internal/config"
	"rulka_wails/internal/content"
	"rulka_wails/internal/fit"
	"rulka_wails/internal/spin"
)

// Work window size of the module (WorkWindow), in reference px.
// See docs/wiki/Layout-Spec.md.
const (
	WorkWidth  = 1386
	WorkHeight = 1040
)

// Entry is a loaded image with a stable ID.
// IDs start at 1 and are never reused, so 0 means "no image".
type Entry struct {
	ID int `json:"id"`
	content.Item
}

// Cell is one strip cell.
type Cell struct {
	// Item is the Entry ID shown in the cell; 0 is an empty cell.
	Item int `json:"item"`
	// Odd is true when the cell uses SPRITE_CELL_ODD_IMG (Alternate mode).
	Odd bool `json:"odd"`
	// Open is true when a Closed-mode cover is slid away.
	Open bool `json:"open"`
}

// Strip is the cell list since the last Fill.
//
// Cell i (i = First + k for Cells[k]) sits at
// y = layout.Top() − i·layout.Step() + offset.
// Cells holds every cell the frontend may need: those present now and,
// while spinning, every cell the plan will spawn.
type Strip struct {
	// Gen grows on every Fill (rebuild); cell indexes restart at 0.
	Gen int `json:"gen"`
	// Offset is the rest offset; while spinning, the plan has the motion.
	Offset float64 `json:"offset"`
	// High is the highest offset since Fill, before the running plan.
	High float64 `json:"high"`
	// Touched is the last cell that ticked the arrows, for spin.Ticks.
	Touched int `json:"touched"`
	// First is the index of Cells[0].
	First int    `json:"first"`
	Cells []Cell `json:"cells"`
	// Retained are entries cells still show that are no longer in Items.
	Retained []Entry `json:"retained"`
}

// Spin is a running plan.
type Spin struct {
	Plan spin.Plan `json:"plan"`
	// StartedAt is when the plan started, Unix ms (Date.now() scale).
	StartedAt float64 `json:"startedAt"`
	// Stop is true for a plan started by the Stop button.
	Stop bool `json:"stop"`
}

// Winner is the cell announced at the end of the last plan.
type Winner struct {
	Cell int `json:"cell"`
	// Item is the Entry ID; 0 if the cell was empty.
	Item int `json:"item"`
}

// State is everything the app window and the OBS page draw.
type State struct {
	// Version grows with every change event.
	Version uint64 `json:"version"`
	// At is when the snapshot was taken, Unix ms.
	At float64 `json:"at"`

	Items      []Entry `json:"items"`
	LastFolder string  `json:"lastFolder"`
	Loading    bool    `json:"loading"`

	Config config.Config `json:"config"`
	// Unsaved is true after a config change that SaveConfig has not
	// stored yet (Rulka's red Save button). Changing a value back
	// does not clear it, as in Rulka.
	Unsaved bool `json:"unsaved"`
	// Field is the cell area (CellsContainer) in the rotated work window.
	Field  fit.Size    `json:"field"`
	Layout spin.Layout `json:"layout"`
	Strip  Strip       `json:"strip"`

	Spinning bool  `json:"spinning"`
	Spin     *Spin `json:"spin"`
	// Rolling is Rulka's rollingProcess != null: the Stop button works.
	Rolling bool    `json:"rolling"`
	Winner  *Winner `json:"winner"`

	// AutoRoll is the auto-roll timer (TriggerTimer and Period).
	AutoRoll autoroll.State `json:"autoRoll"`
}

// FieldSize is the cell area for c: the work window minus fieldSize.
// At 90° and 270° the work window swaps width and height.
func FieldSize(c config.Config) fit.Size {
	w, h := float64(WorkWidth), float64(WorkHeight)
	if fit.Sideways(c.StartRotation) {
		w, h = h, w
	}
	f := c.FieldSize
	return fit.Size{W: max(w-f.Left-f.Right, 0), H: max(h-f.Top-f.Bottom, 0)}
}

// snapshotLocked copies the state. s.mu must be held.
func (s *Service) snapshotLocked() State {
	st := State{
		Version:    s.version,
		At:         millis(s.clock.Now()),
		Items:      slices.Clone(s.items),
		LastFolder: s.lastFolder,
		Loading:    s.loading,
		Config:     s.cfg.Clone(),
		Unsaved:    s.unsaved,
		Field:      s.field,
		Layout:     s.layout,
		Strip: Strip{
			Gen:      s.gen,
			Offset:   s.offset,
			High:     s.high,
			Touched:  s.touched,
			First:    s.base,
			Cells:    slices.Clone(s.cells),
			Retained: s.retained(),
		},
		Rolling:  s.rolling,
		AutoRoll: s.auto.t.State(),
	}
	if st.Items == nil {
		st.Items = []Entry{}
	}
	if st.Strip.Cells == nil {
		st.Strip.Cells = []Cell{}
	}
	if s.plan != nil {
		p := *s.plan
		p.Segments = slices.Clone(p.Segments)
		st.Spinning = true
		st.Spin = &Spin{Plan: p, StartedAt: millis(s.started), Stop: s.stopPlan}
	}
	if s.winner != nil {
		w := *s.winner
		st.Winner = &w
	}
	return st
}

// retained lists entries shown in cells but not in the list, by ID.
func (s *Service) retained() []Entry {
	in := make(map[int]bool, len(s.items))
	for _, e := range s.items {
		in[e.ID] = true
	}
	out := []Entry{}
	for _, c := range s.cells {
		if c.Item != 0 && !in[c.Item] {
			in[c.Item] = true
			out = append(out, s.byID[c.Item])
		}
	}
	slices.SortFunc(out, func(a, b Entry) int { return a.ID - b.ID })
	return out
}
