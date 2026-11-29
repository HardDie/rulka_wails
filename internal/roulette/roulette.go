// Package roulette owns the Image Roulette runtime state.
//
// It ties config, content, random, spin and fit together the way Rulka's
// ImageRouletteController, Roulette and ContentFiller do. Go decides
// every cell's content and every spin; the app window and the OBS page
// only draw State (ADR 006, docs/wiki/Roulette-Service.md).
//
// A Service is safe for concurrent use. Change events go to subscribers
// in order, one at a time. A subscriber must not call a mutating method
// from inside OnChange (it would deadlock); start a goroutine instead.
package roulette

import (
	"errors"
	"reflect"
	"slices"
	"sync"
	"time"

	"rulka_wails/internal/autoroll"
	"rulka_wails/internal/config"
	"rulka_wails/internal/content"
	"rulka_wails/internal/fit"
	"rulka_wails/internal/random"
	"rulka_wails/internal/spin"
)

// ErrBusy reports a load while another load runs; Rulka ignores it.
var ErrBusy = errors.New("roulette: a load is already running")

// Subscriber gets every new State.
type Subscriber interface {
	OnChange(State)
}

// Func adapts a function to Subscriber.
type Func func(State)

// OnChange calls f.
func (f Func) OnChange(st State) { f(st) }

// Options configure New. Zero values are fine except Config.
type Options struct {
	// Config is the loaded config (config.Load); it is clamped.
	Config config.Config
	// LastFolder is the remembered folder (content.LoadState).
	LastFolder string
	// RNG drives content picks; nil seeds math/rand from the clock.
	RNG random.RNG
	// Clock is the time source; nil is SystemClock.
	Clock Clock
	// SaveConfig stores the config; SaveConfig() calls it (ADR 003:
	// only on an explicit Save).
	SaveConfig func(config.Config) error
	// SaveContent, if set, stores the last folder after every load.
	SaveContent func(content.State) error
}

// Service is the roulette: image list, strip, spin and winner.
type Service struct {
	mu          sync.Mutex
	clock       Clock
	filler      *random.Filler
	saveConfig  func(config.Config) error
	saveContent func(content.State) error

	cfg    config.Config
	field  fit.Size
	layout spin.Layout

	items      []Entry
	byID       map[int]Entry
	byPath     map[string]int
	nextID     int
	lastFolder string
	loading    bool

	gen               int
	base              int
	cells             []Cell
	spawned, disposed int
	color, colorMark  int
	offset, high      float64
	touched           int
	plan              *spin.Plan
	started           time.Time
	stopPlan, rolling bool
	timer             Timer
	token             int
	winner            *Winner
	version           uint64
	// unsaved: the config changed since the last SaveConfig (ADR 012).
	unsaved bool
	// auto is the auto-roll timer (autoroll.go).
	auto autoState

	subMu   sync.Mutex
	subs    map[int]Subscriber
	nextSub int
	// notifyMu keeps change events in order.
	notifyMu sync.Mutex
}

// New returns a service with an empty list and a filled strip.
// Like Rulka's start (RotateModule → SetWorkFieldSize), the cell height
// is recounted for the field first.
func New(o Options) *Service {
	s := &Service{
		clock:       o.Clock,
		saveConfig:  o.SaveConfig,
		saveContent: o.SaveContent,
		lastFolder:  o.LastFolder,
		byID:        map[int]Entry{},
		byPath:      map[string]int{},
		nextID:      1,
		subs:        map[int]Subscriber{},
		auto:        autoState{t: autoroll.New()},
	}
	if s.clock == nil {
		s.clock = SystemClock()
	}
	rng := o.RNG
	if rng == nil {
		rng = random.NewRNG(time.Now().UnixNano())
	}
	s.filler = random.New(rng)
	s.cfg = recount(o.Config.Clamp())
	s.fill()
	return s
}

// State returns the current state.
func (s *Service) State() State {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.snapshotLocked()
}

// Entry returns the entry with id while the list, a cell or the random
// pool still refers to it. Image servers use it to map IDs to files.
func (s *Service) Entry(id int) (Entry, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	e, ok := s.byID[id]
	return e, ok
}

// Subscribe adds sub; cancel removes it.
func (s *Service) Subscribe(sub Subscriber) (cancel func()) {
	s.subMu.Lock()
	defer s.subMu.Unlock()
	id := s.nextSub
	s.nextSub++
	s.subs[id] = sub
	return func() {
		s.subMu.Lock()
		defer s.subMu.Unlock()
		delete(s.subs, id)
	}
}

// commit bumps the version, unlocks s.mu and sends the new state.
// Events leave in the order of their changes.
func (s *Service) commit() {
	s.version++
	st := s.snapshotLocked()
	s.notifyMu.Lock()
	s.mu.Unlock()
	defer s.notifyMu.Unlock()
	s.subMu.Lock()
	ids := make([]int, 0, len(s.subs))
	for id := range s.subs {
		ids = append(ids, id)
	}
	slices.Sort(ids)
	subs := make([]Subscriber, len(ids))
	for i, id := range ids {
		subs[i] = s.subs[id]
	}
	s.subMu.Unlock()
	for _, sub := range subs {
		sub.OnChange(st)
	}
}

// Close cancels the pending spin end and timer tick.
// The state stays as it is.
func (s *Service) Close() {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.stopTimer()
	s.stopAuto()
}

// ---- Spin ----

// elapsed is the time since the running plan started, in seconds.
func (s *Service) elapsed() float64 {
	return s.clock.Now().Sub(s.started).Seconds()
}

// prefixEnd is when the plan's winner snap starts (or the plan ends).
func prefixEnd(p spin.Plan) float64 {
	for _, g := range p.Segments {
		if g.Phase == spin.Snap {
			return g.Start
		}
	}
	return p.Duration
}

// planMax is the highest offset a plan reaches.
func planMax(p spin.Plan) float64 {
	m := max(p.Start.Offset, p.Final)
	for _, g := range p.Segments {
		d := g.Duration
		m = max(m, g.Offset, g.Offset+g.Speed*d+g.Accel*d*d/2)
	}
	return m
}

// curHigh is the highest offset so far, t seconds into the plan.
// The strip only moves up before the snap, and the snap is linear.
func (s *Service) curHigh(t float64) float64 {
	if s.plan == nil {
		return s.high
	}
	p := *s.plan
	return max(s.high, p.At(min(t, prefixEnd(p))).Offset, p.At(t).Offset)
}

// settle stores the strip at t seconds into the plan as the rest state
// and returns its motion.
func (s *Service) settle(t float64) spin.State {
	st := s.plan.At(t)
	s.high = s.curHigh(t)
	s.offset = st.Offset
	s.markTouched()
	return st
}

// now is the strip motion right now, settling a running plan.
func (s *Service) now() spin.State {
	if s.plan == nil {
		return spin.State{Offset: s.offset}
	}
	return s.settle(s.elapsed())
}

// locked is Rulka's `locked`: the winner snap is running.
func (s *Service) locked() bool {
	return s.plan != nil && s.plan.PhaseAt(s.elapsed()) == spin.Snap
}

func (s *Service) stopTimer() {
	if s.timer != nil {
		s.timer.Stop()
		s.timer = nil
	}
	s.token++
}

// schedule arms the end of the running plan, d seconds from now.
func (s *Service) schedule(d float64) {
	s.stopTimer()
	tok := s.token
	s.timer = s.clock.AfterFunc(seconds(max(d, 0)), func() { s.finish(tok) })
}

// halt drops the running plan; the strip stays where it is (Roulette.Stop).
func (s *Service) halt() {
	if s.plan != nil {
		s.now()
	}
	s.stopTimer()
	s.plan = nil
	s.stopPlan, s.rolling = false, false
	s.trim(s.high)
}

func (s *Service) start(p spin.Plan, stop bool) {
	s.plan = &p
	s.started = s.clock.Now()
	s.stopPlan = stop
	if !stop {
		s.rolling = true
	}
	s.winner = nil
	s.advance(planMax(p))
	s.schedule(p.Duration)
}

// Spin is Roulette.Roll. It is ignored during the winner snap.
// While moving, it restarts from the current speed.
func (s *Service) Spin() bool {
	s.mu.Lock()
	if !s.spinLocked() {
		s.mu.Unlock()
		return false
	}
	s.commit()
	return true
}

// spinLocked starts a roll with s.mu held; false during the snap.
func (s *Service) spinLocked() bool {
	if s.locked() {
		return false
	}
	from := s.now()
	s.start(spin.Roll(spin.NewMotion(s.cfg), s.layout, from, s.has), false)
	return true
}

// Stop is Roulette.StopRoll: decelerate, then snap the winner.
//
// It works while a roll runs and no stop does. Rulka's quirk is kept:
// a manual stop leaves the roll "running", so a later Stop at rest snaps
// and announces the winner again.
func (s *Service) Stop() bool {
	s.mu.Lock()
	if !s.rolling || s.stopPlan || s.locked() {
		s.mu.Unlock()
		return false
	}
	from := s.now()
	s.start(spin.Stop(spin.NewMotion(s.cfg), s.layout, from, s.has), true)
	s.commit()
	return true
}

// finish ends the plan of token tok: AnnounceWinner.
func (s *Service) finish(tok int) {
	s.mu.Lock()
	if s.plan == nil || tok != s.token {
		s.mu.Unlock()
		return
	}
	p := *s.plan
	s.plan, s.timer = nil, nil
	s.high = max(s.high, planMax(p))
	s.offset = p.Final
	s.markTouched()
	if s.stopPlan {
		s.stopPlan = false
	} else {
		s.rolling = false
	}
	if p.Winner >= 0 {
		w := &Winner{Cell: p.Winner}
		if c := s.cell(p.Winner); c != nil {
			w.Item = c.Item
			if s.cfg.CellMode == config.CellClosed {
				c.Open = !c.Open
			}
		}
		s.winner = w
	}
	s.trim(s.high)
	s.prune()
	s.commit()
}

// replan picks the winner again after cells changed during a spin.
// The motion stays; only the snap is rebuilt. Once the snap runs, the
// winner is fixed (Rulka's AdjustWinner holds the cell).
func (s *Service) replan(t float64) {
	if s.plan == nil {
		return
	}
	p := *s.plan
	te := prefixEnd(p)
	if t >= te {
		return
	}
	segs := make([]spin.Segment, 0, len(p.Segments))
	for _, g := range p.Segments {
		if g.Phase != spin.Snap {
			segs = append(segs, g)
		}
	}
	tail := spin.Stop(spin.NewMotion(s.cfg), s.layout, spin.State{Offset: p.At(te).Offset}, s.has)
	for _, g := range tail.Segments {
		g.Start += te
		segs = append(segs, g)
	}
	p.Segments = segs
	p.Winner = tail.Winner
	p.Final = tail.Final
	p.Duration = te + tail.Duration
	s.plan = &p
	s.advance(planMax(p))
	s.schedule(p.Duration - t)
}

// ---- Content ----

// change runs a content change that resets the filler, at the current
// moment of a spin or at rest, then refills the present cells if refill.
func (s *Service) change(apply func(), refill bool) {
	t := 0.0
	if s.plan != nil {
		t = s.elapsed()
	}
	h := s.curHigh(t)
	s.rewind(h)
	apply()
	if refill {
		s.fillPresent(h)
	}
	s.replan(t)
}

func (s *Service) contentItems() []content.Item {
	out := make([]content.Item, len(s.items))
	for i, e := range s.items {
		out[i] = e.Item
	}
	return out
}

// setItems makes items the list and the filler's options.
func (s *Service) setItems(items []Entry) {
	s.items = items
	s.filler.SetOptions(s.contentItems())
}

// register gives new IDs to loaded items.
func (s *Service) register(items []content.Item) []Entry {
	out := make([]Entry, len(items))
	for i, it := range items {
		e := Entry{ID: s.nextID, Item: it}
		s.nextID++
		s.byID[e.ID] = e
		s.byPath[it.Path] = e.ID
		out[i] = e
	}
	return out
}

// prune forgets entries no list item, cell or pool slot refers to.
func (s *Service) prune() {
	keep := map[int]bool{}
	for _, e := range s.items {
		keep[e.ID] = true
	}
	for _, c := range s.cells {
		keep[c.Item] = true
	}
	for _, it := range s.filler.Available() {
		keep[s.byPath[it.Path]] = true
	}
	for id, e := range s.byID {
		if !keep[id] {
			delete(s.byID, id)
			if s.byPath[e.Path] == id {
				delete(s.byPath, e.Path)
			}
		}
	}
}

// LoadFolder is "Open folder": the list becomes every image under dir.
// A second load while one runs returns ErrBusy and changes nothing.
// skipped lists files that failed to decode.
func (s *Service) LoadFolder(dir string) (skipped []error, err error) {
	err = s.load(func(l *content.Library) error {
		var e error
		skipped, e = l.LoadFolder(dir)
		return e
	})
	return skipped, err
}

// LoadFile is "Open file": the list becomes the one image at path.
func (s *Service) LoadFile(path string) error {
	return s.load(func(l *content.Library) error { return l.LoadFile(path) })
}

// load runs a load without holding the lock during file IO.
// Like LoadImagesCoroutine, the list view is cleared first; a failed
// load leaves the list and the cells empty.
func (s *Service) load(fn func(*content.Library) error) error {
	s.mu.Lock()
	if s.loading {
		s.mu.Unlock()
		return ErrBusy
	}
	s.loading = true
	s.items = nil
	lib := content.New(s.lastFolder)
	s.commit()

	err := fn(lib)

	s.mu.Lock()
	s.loading = false
	s.lastFolder = lib.LastFolder()
	entries := s.register(lib.Items())
	s.change(func() { s.setItems(entries) }, true)
	s.prune()
	if err == nil && s.saveContent != nil {
		err = s.saveContent(lib.State())
	}
	s.commit()
	return err
}

// Remove is the row's remove button: Reset and FillPresent.
func (s *Service) Remove(index int) error {
	s.mu.Lock()
	if index < 0 || index >= len(s.items) {
		s.mu.Unlock()
		return content.ErrIndex
	}
	s.change(func() {
		s.setItems(slices.Delete(slices.Clone(s.items), index, index+1))
	}, true)
	s.commit()
	return nil
}

// Clear empties the list; every cell becomes empty.
// Bindings call it when a picker is cancelled (Rulka clears before the
// dialog opens).
func (s *Service) Clear() {
	s.mu.Lock()
	s.change(func() { s.setItems(nil) }, true)
	s.prune()
	s.commit()
}

// Regenerate is the Regenerate button (ToggleDuplicates): Reset and
// FillPresent.
func (s *Service) Regenerate() {
	s.mu.Lock()
	s.change(s.filler.Reset, true)
	s.commit()
}

// DeleteWinner is DeleteWinnerRelatedContent: remove the central cell's
// image from the list and empty that cell. Other cells keep their images.
//
// Rulka's list view and filler share one list, and both remove the first
// item with the image's name: with two same-named images, two go.
func (s *Service) DeleteWinner() (Entry, bool) {
	s.mu.Lock()
	t := 0.0
	off := s.offset
	if s.plan != nil {
		t = s.elapsed()
		off = s.plan.At(t).Offset
	}
	h := s.curHigh(t)
	s.advance(h)
	first, last := s.layout.Range(h)
	i, ok := s.layout.Central(off, func(i int) bool {
		return i >= first && i <= last && s.cell(i) != nil
	})
	if !ok || s.cell(i).Item == 0 {
		s.mu.Unlock()
		return Entry{}, false
	}
	e := s.byID[s.cell(i).Item]
	s.change(func() {
		items := slices.Clone(s.items)
		for range 2 {
			if k := slices.IndexFunc(items, func(x Entry) bool { return x.Name == e.Name }); k >= 0 {
				items = slices.Delete(items, k, k+1)
			}
		}
		s.setItems(items)
		s.cell(i).Item = 0
	}, false)
	s.winner = nil
	s.commit()
	return e, true
}

// ToggleCover is a click on a Closed-mode cell: slide its cover.
func (s *Service) ToggleCover(cell int) bool {
	s.mu.Lock()
	c := s.cell(cell)
	if c == nil || s.cfg.CellMode != config.CellClosed {
		s.mu.Unlock()
		return false
	}
	c.Open = !c.Open
	s.commit()
	return true
}

// ---- Config ----

// recount is SetWorkFieldSize: the cell height is rewritten so that
// round(field / (height + gap)) cells fill the field.
func recount(c config.Config) config.Config {
	h := FieldSize(c).H
	return c.WithCellsCount(h, c.CellsCount(h))
}

// UpdateConfig applies a new config, as the settings panel does.
//
//   - fieldSize or rotation: recount the cell height, rebuild the strip.
//   - cell height, gap or mode: rebuild the strip (CheckCellParameters).
//   - cell width only: stop the spin, keep the cells.
//   - random mode: Reset and FillPresent.
//   - anything else (speeds, arrows, images, sprites, sounds): stored;
//     speeds apply from the next Spin or Stop.
//
// The config is clamped. It is not saved; see SaveConfig.
func (s *Service) UpdateConfig(c config.Config) {
	s.mu.Lock()
	s.update(c.Clamp())
}

// Rotate is RotateModuleButton(90).
func (s *Service) Rotate() {
	s.mu.Lock()
	c := s.cfg.Clone()
	c.StartRotation = config.NormalizeRotation(c.StartRotation + 90)
	s.update(c)
}

// SetCellCount is the "Cell count" field: it rewrites the cell height.
func (s *Service) SetCellCount(n int) {
	s.mu.Lock()
	s.update(s.cfg.WithCellsCount(s.field.H, n))
}

// SaveConfig is the Save button: it stores the current config through
// Options.SaveConfig. Without one it does nothing.
// A successful save clears State.Unsaved.
func (s *Service) SaveConfig() error {
	s.mu.Lock()
	if s.saveConfig == nil {
		s.mu.Unlock()
		return nil
	}
	if err := s.saveConfig(s.cfg.Clone()); err != nil {
		s.mu.Unlock()
		return err
	}
	if !s.unsaved {
		s.mu.Unlock()
		return nil
	}
	s.unsaved = false
	s.commit()
	return nil
}

// update applies c with s.mu held, then commits.
func (s *Service) update(c config.Config) {
	old := s.cfg
	if c.StartRotation != old.StartRotation || c.FieldSize != old.FieldSize {
		c = recount(c)
	}
	if !reflect.DeepEqual(c, old) {
		s.unsaved = true
	}
	s.cfg = c
	switch {
	case c.CellHeight != old.CellHeight || c.CellGap != old.CellGap ||
		c.CellMode != old.CellMode || c.StartRotation != old.StartRotation ||
		c.FieldSize != old.FieldSize:
		s.fill()
	default:
		if c.CellWidth != old.CellWidth {
			s.halt()
		}
		if c.RandomMode != old.RandomMode {
			s.change(s.filler.Reset, true)
		}
	}
	s.commit()
}
