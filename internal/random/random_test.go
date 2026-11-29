package random

import (
	"slices"
	"strings"
	"testing"

	"rulka_wails/internal/config"
	"rulka_wails/internal/content"
)

// fakeRNG returns scripted values, for exact sequences.
type fakeRNG struct {
	ints  []int
	perms [][]int
}

func (r *fakeRNG) Intn(n int) int {
	if len(r.ints) == 0 {
		return 0
	}
	v := r.ints[0]
	r.ints = r.ints[1:]
	return v % n
}

func (r *fakeRNG) Perm(n int) []int {
	if len(r.perms) == 0 || len(r.perms[0]) != n {
		p := make([]int, n)
		for i := range p {
			p[i] = i
		}
		return p
	}
	p := r.perms[0]
	r.perms = r.perms[1:]
	return p
}

func items(names ...string) []content.Item {
	out := make([]content.Item, len(names))
	for i, n := range names {
		out[i] = content.Item{Name: n, Path: "/img/" + n + ".png"}
	}
	return out
}

func list(its []content.Item) string {
	out := make([]string, len(its))
	for i, it := range its {
		out[i] = it.Name
	}
	return strings.Join(out, ",")
}

// draw takes k picks; an empty pick is "-".
func draw(f *Filler, mode config.RandomMode, k int) string {
	out := make([]string, k)
	for i := range out {
		it, ok := f.Next(mode)
		if !ok {
			out[i] = "-"
			continue
		}
		out[i] = it.Name
	}
	return strings.Join(out, ",")
}

func seeded(names ...string) *Filler {
	f := New(NewRNG(42))
	f.SetOptions(items(names...))
	return f
}

func TestFullRandom(t *testing.T) {
	tests := []struct {
		name string
		rng  *fakeRNG
		opts []string
		k    int
		want string
	}{
		{"empty list", &fakeRNG{}, nil, 2, "-,-"},
		{"one item repeats", &fakeRNG{ints: []int{0, 0, 0}}, []string{"a"}, 3, "a,a,a"},
		{"repeats allowed", &fakeRNG{ints: []int{1, 1, 0, 2}}, []string{"a", "b", "c"}, 4, "b,b,a,c"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			f := New(tc.rng)
			f.SetOptions(items(tc.opts...))
			if got := draw(f, config.FullRandom, tc.k); got != tc.want {
				t.Fatalf("got %s, want %s", got, tc.want)
			}
			if len(f.Available()) != len(tc.opts) {
				t.Fatalf("pool changed: %v", f.Available())
			}
		})
	}
}

func TestFullRandomSeeded(t *testing.T) {
	f := seeded("a", "b", "c")
	seen := map[string]int{}
	for range 3000 {
		it, ok := f.Next(config.FullRandom)
		if !ok {
			t.Fatal("empty pick")
		}
		seen[it.Name]++
	}
	for _, n := range []string{"a", "b", "c"} {
		if seen[n] < 900 || seen[n] > 1100 {
			t.Fatalf("not uniform: %v", seen)
		}
	}
	// Same seed, same sequence.
	if a, b := draw(seeded("a", "b", "c"), 0, 20), draw(seeded("a", "b", "c"), 0, 20); a != b {
		t.Fatalf("not reproducible: %s vs %s", a, b)
	}
}

func TestRandomOnScreen(t *testing.T) {
	tests := []struct {
		name     string
		ints     []int
		opts     []string
		k        int
		returned []string
		then     int
		want     string
		pool     string
	}{
		{"empty list", nil, nil, 1, nil, 0, "-", ""},
		{"no repeats, then dry", []int{1, 0, 0}, []string{"a", "b", "c"}, 4, nil, 0, "b,a,c,-", ""},
		{"returned item is picked again", []int{0, 0, 0}, []string{"a", "b"}, 2, []string{"a"}, 1, "a,b,a", ""},
		{"return goes to the end", []int{0, 1}, []string{"a", "b", "c"}, 1, []string{"a"}, 1, "a,c", "b,a"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			f := New(&fakeRNG{ints: tc.ints})
			f.SetOptions(items(tc.opts...))
			got := draw(f, config.RandomOnScreen, tc.k)
			for _, it := range items(tc.returned...) {
				f.Return(it)
			}
			if tc.then > 0 {
				got += "," + draw(f, config.RandomOnScreen, tc.then)
			}
			if got != tc.want {
				t.Fatalf("got %s, want %s", got, tc.want)
			}
			if p := list(f.Available()); p != tc.pool {
				t.Fatalf("pool %s, want %s", p, tc.pool)
			}
			if f.Len() != len(tc.opts) {
				t.Fatalf("list changed: %d", f.Len())
			}
		})
	}
}

func TestRandomOnScreenSeeded(t *testing.T) {
	names := []string{"a", "b", "c", "d", "e", "f"}
	f := seeded(names...)
	// Five cells on screen: all different.
	shown := strings.Split(draw(f, config.RandomOnScreen, 5), ",")
	if len(slices.Compact(slices.Sorted(slices.Values(shown)))) != 5 {
		t.Fatalf("repeat on screen: %v", shown)
	}
	// Scroll for a while: one cell leaves, one comes, never a repeat.
	for range 200 {
		f.Return(content.Item{Name: shown[0], Path: "/img/" + shown[0] + ".png"})
		it, ok := f.Next(config.RandomOnScreen)
		if !ok {
			t.Fatal("empty pick")
		}
		shown = append(shown[1:], it.Name)
		if slices.Contains(shown[:4], it.Name) {
			t.Fatalf("repeat on screen: %v", shown)
		}
	}
}

func TestRandomList(t *testing.T) {
	tests := []struct {
		name  string
		perms [][]int
		opts  []string
		k     int
		want  string
	}{
		{"empty list", nil, nil, 2, "-,-"},
		{"one item", nil, []string{"a"}, 3, "a,a,a"},
		{"reshuffles each pass", [][]int{{2, 0, 1}, {1, 2, 0}, {0, 1, 2}}, []string{"a", "b", "c"}, 9, "c,a,b,b,c,a,a,b,c"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			f := New(&fakeRNG{})
			f.rng = &fakeRNG{perms: tc.perms}
			f.SetOptions(items(tc.opts...))
			if got := draw(f, config.RandomList, tc.k); got != tc.want {
				t.Fatalf("got %s, want %s", got, tc.want)
			}
		})
	}
}

func TestRandomListSeeded(t *testing.T) {
	names := []string{"a", "b", "c", "d", "e"}
	f := seeded(names...)
	var passes []string
	for range 4 {
		pass := strings.Split(draw(f, config.RandomList, 5), ",")
		if !slices.Equal(slices.Sorted(slices.Values(pass)), names) {
			t.Fatalf("pass is not a permutation: %v", pass)
		}
		passes = append(passes, strings.Join(pass, ","))
	}
	if passes[0] == passes[1] && passes[1] == passes[2] && passes[2] == passes[3] {
		t.Fatalf("never reshuffled: %v", passes)
	}
}

func TestCycledRandomList(t *testing.T) {
	tests := []struct {
		name  string
		perms [][]int
		opts  []string
		k     int
		want  string
	}{
		{"empty list", nil, nil, 2, "-,-"},
		{"one item", nil, []string{"a"}, 2, "a,a"},
		{"same order every pass", [][]int{{2, 0, 1}, {1, 2, 0}}, []string{"a", "b", "c"}, 7, "c,a,b,c,a,b,c"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			f := New(&fakeRNG{})
			f.rng = &fakeRNG{perms: tc.perms}
			f.SetOptions(items(tc.opts...))
			if got := draw(f, config.CycledRandomList, tc.k); got != tc.want {
				t.Fatalf("got %s, want %s", got, tc.want)
			}
		})
	}
}

func TestCycledRandomListSeeded(t *testing.T) {
	f := seeded("a", "b", "c", "d", "e")
	first := draw(f, config.CycledRandomList, 5)
	for range 3 {
		if got := draw(f, config.CycledRandomList, 5); got != first {
			t.Fatalf("order changed: %s, want %s", got, first)
		}
	}
	// Reset makes a new order (seed 42 gives a different one).
	f.Reset()
	if got := draw(f, config.CycledRandomList, 5); got == first {
		t.Fatalf("reset kept order %s", got)
	}
}

func TestResetRefillsPool(t *testing.T) {
	f := New(&fakeRNG{ints: []int{0, 0}})
	f.SetOptions(items("a", "b", "c"))
	draw(f, config.RandomOnScreen, 2)
	if got := list(f.Available()); got != "c" {
		t.Fatalf("pool %s", got)
	}
	f.Reset()
	if got := list(f.Available()); got != "a,b,c" {
		t.Fatalf("pool after reset %s", got)
	}
	// Rulka quirk: cells still on screen come back and double in the pool.
	f.Return(items("a")[0])
	if got := list(f.Available()); got != "a,b,c,a" {
		t.Fatalf("pool after return %s", got)
	}
}

func TestResetRestartsList(t *testing.T) {
	f := New(&fakeRNG{})
	f.rng = &fakeRNG{perms: [][]int{{2, 1, 0}, {0, 2, 1}}}
	f.SetOptions(items("a", "b", "c"))
	if got := draw(f, config.CycledRandomList, 1); got != "c" {
		t.Fatalf("got %s", got)
	}
	f.Reset()
	if got := draw(f, config.CycledRandomList, 3); got != "a,c,b" {
		t.Fatalf("after reset %s", got)
	}
}

func TestDelete(t *testing.T) {
	tests := []struct {
		name    string
		opts    []string
		del     content.Item
		wantIdx int
		want    string
	}{
		{"middle", []string{"a", "b", "c"}, items("b")[0], 1, "a,c"},
		{"missing", []string{"a", "b"}, items("z")[0], -1, "a,b"},
		{"empty list", nil, items("a")[0], -1, ""},
		{"first with that name", []string{"x", "a", "x"}, content.Item{Name: "x", Path: "/other/x.jpg"}, 0, "a,x"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			f := New(NewRNG(1))
			f.SetOptions(items(tc.opts...))
			draw(f, config.RandomOnScreen, 1)
			if got := f.Delete(tc.del); got != tc.wantIdx {
				t.Fatalf("index %d, want %d", got, tc.wantIdx)
			}
			if got := list(f.Options()); got != tc.want {
				t.Fatalf("list %s, want %s", got, tc.want)
			}
			// Delete always resets: the pool is the whole list again.
			if got := list(f.Available()); got != tc.want {
				t.Fatalf("pool %s, want %s", got, tc.want)
			}
		})
	}
}

func TestClear(t *testing.T) {
	f := seeded("a", "b")
	f.Clear()
	if f.Len() != 0 || len(f.Available()) != 0 {
		t.Fatalf("not empty: %v %v", f.Options(), f.Available())
	}
	for _, m := range []config.RandomMode{config.FullRandom, config.RandomOnScreen, config.RandomList, config.CycledRandomList} {
		if _, ok := f.Next(m); ok {
			t.Fatalf("mode %d: pick from empty list", m)
		}
	}
}

func TestSetOptionsCopies(t *testing.T) {
	in := items("a", "b")
	f := seeded()
	f.SetOptions(in)
	in[0].Name = "z"
	out := f.Options()
	out[1].Name = "y"
	if got := list(f.Options()); got != "a,b" {
		t.Fatalf("list shared with caller: %s", got)
	}
}

// Rulka's GetContent throws and shows nothing when the permutation is stale.
func TestStalePermutation(t *testing.T) {
	t.Run("pool shrank", func(t *testing.T) {
		f := New(&fakeRNG{ints: []int{0}})
		f.rng = &fakeRNG{ints: []int{0}, perms: [][]int{{2, 0, 1}}}
		f.SetOptions(items("a", "b", "c"))
		draw(f, config.RandomOnScreen, 1) // pool: b,c
		if got := draw(f, config.RandomList, 3); got != "-,b,c" {
			t.Fatalf("got %s", got)
		}
	})
	t.Run("pool grew from empty", func(t *testing.T) {
		f := New(&fakeRNG{})
		f.Return(items("a")[0])
		for _, m := range []config.RandomMode{config.RandomList, config.CycledRandomList} {
			if got := draw(f, m, 1); got != "-" {
				t.Fatalf("mode %d: got %s", m, got)
			}
		}
		if got := draw(f, config.FullRandom, 1); got != "a" {
			t.Fatalf("full random: got %s", got)
		}
	})
}
