// Package random picks the image for each new roulette cell.
//
// It ports Rulka's ContentFiller and ContentRandomizer.
// See docs/wiki/Mechanics.md §3 and §4.
// A Filler is not safe for concurrent use; the roulette service owns it.
package random

import (
	"math/rand"

	"rulka_wails/internal/config"
	"rulka_wails/internal/content"
)

// RNG is the randomness a Filler needs. *rand.Rand satisfies it.
type RNG interface {
	// Intn returns a uniform int in [0, n); n > 0.
	Intn(n int) int
	// Perm returns a uniform permutation of [0, n).
	Perm(n int) []int
}

// NewRNG returns a math/rand source seeded with seed.
func NewRNG(seed int64) *rand.Rand {
	return rand.New(rand.NewSource(seed))
}

// Filler is Rulka's ContentFiller with its ContentRandomizer.
type Filler struct {
	rng RNG
	// options is the whole image list (ContentFiller.options).
	options []content.Item
	// available is the pool picks come from (availableOptions).
	available []content.Item
	// perm and pos are ContentRandomizer._shuffledList and _currentIndex.
	perm []int
	pos  int
}

// New returns an empty filler that draws from rng.
func New(rng RNG) *Filler {
	f := &Filler{rng: rng}
	f.Reset()
	return f
}

// SetOptions replaces the list with items, then resets.
// It is Rulka's Clear followed by AddContent.
func (f *Filler) SetOptions(items []content.Item) {
	f.options = append([]content.Item(nil), items...)
	f.Reset()
}

// Clear empties the list, then resets.
func (f *Filler) Clear() {
	f.SetOptions(nil)
}

// Options returns a copy of the whole list.
func (f *Filler) Options() []content.Item {
	return append([]content.Item(nil), f.options...)
}

// Available returns a copy of the pool picks come from.
func (f *Filler) Available() []content.Item {
	return append([]content.Item(nil), f.available...)
}

// Len is the size of the whole list.
func (f *Filler) Len() int {
	return len(f.options)
}

// Reset refills the pool from the list and makes a new permutation.
//
// Items still shown in cells are not taken out of the pool.
// In RandomOnScreen mode they come back again through Return.
// That doubles them in the pool, as in Rulka.
func (f *Filler) Reset() {
	f.available = append([]content.Item(nil), f.options...)
	f.shuffle()
}

func (f *Filler) shuffle() {
	f.pos = 0
	f.perm = f.rng.Perm(len(f.available))
}

// Next returns the content for a new cell (GetContent).
// ok is false when there is nothing to show: the cell stays empty.
func (f *Filler) Next(mode config.RandomMode) (it content.Item, ok bool) {
	n := len(f.available)
	if n == 0 {
		return content.Item{}, false
	}
	var i int
	switch mode {
	case config.RandomList:
		i = f.step(true)
	case config.CycledRandomList:
		i = f.step(false)
	default:
		i = f.rng.Intn(n)
	}
	if i >= n {
		// The permutation is older than the pool; Rulka throws and shows nothing.
		return content.Item{}, false
	}
	it = f.available[i]
	if mode == config.RandomOnScreen {
		f.available = append(f.available[:i], f.available[i+1:]...)
	}
	return it, true
}

// step walks the permutation.
// At its end it reshuffles (RandomList) or starts over (CycledRandomList).
func (f *Filler) step(reshuffle bool) int {
	if f.pos >= len(f.perm) {
		// Empty permutation over a pool that grew; Rulka throws here.
		return len(f.available)
	}
	i := f.perm[f.pos]
	f.pos++
	if f.pos >= len(f.perm) {
		if reshuffle {
			f.shuffle()
		} else {
			f.pos = 0
		}
	}
	return i
}

// Return puts the content of a cell that left the strip back in the pool.
// Rulka calls it in RandomOnScreen mode only; empty cells give nothing back.
func (f *Filler) Return(it content.Item) {
	f.available = append(f.available, it)
}

// Delete removes the first list item with its name, then resets.
// It returns the removed index, or -1 if no item has that name.
// Rulka matches by name only (Content.FullName), not by path.
func (f *Filler) Delete(it content.Item) int {
	idx := -1
	for i, o := range f.options {
		if o.Name == it.Name {
			idx = i
			break
		}
	}
	if idx >= 0 {
		f.options = append(f.options[:idx], f.options[idx+1:]...)
	}
	f.Reset()
	return idx
}
