package roulette

import (
	"os"
	"regexp"
	"slices"
	"strconv"
	"testing"

	"rulka_wails/internal/config"
)

// sidewaysMode is the default config at 90° with a random mode.
func sidewaysMode(mode config.RandomMode) config.Config {
	c := listMode(mode)
	c.StartRotation = 90
	return c
}

// item is the entry of cell i.
func item(t *testing.T, st State, i int) int {
	t.Helper()
	k := i - st.Strip.First
	if k < 0 || k >= len(st.Strip.Cells) {
		t.Fatalf("no cell %d: first %d, %d cells", i, st.Strip.First, len(st.Strip.Cells))
	}
	return st.Strip.Cells[k].Item
}

// checkSides: at rest the cells cover the field plus SideMargin a side.
func checkSides(t *testing.T, st State) {
	t.Helper()
	l := st.Layout
	edge := l.Field/2 + SideMargin
	first, last := st.Strip.First, st.Strip.First+len(st.Strip.Cells)-1
	if y := l.Y(first, st.Strip.Offset) + l.CellHeight/2; y < edge {
		t.Errorf("first cell %d ends at %v, want %v", first, y, edge)
	}
	if y := l.Y(last, st.Strip.Offset) - l.CellHeight/2; y > -edge {
		t.Errorf("last cell %d ends at %v, want %v", last, y, -edge)
	}
}

func TestSideCellsCoverMargin(t *testing.T) {
	for _, gap := range []float64{0, 10, 400} {
		for _, count := range []int{1, 5, 40} {
			c := sidewaysMode(config.RandomList)
			c.CellGap = gap
			c = c.WithCellsCount(FieldSize(c).H, count)
			s, clk := newTest(t, c, 30)
			checkSides(t, s.State())
			for range 3 {
				checkSides(t, spinToEnd(t, s, clk))
			}
		}
	}
}

func TestSideCellsVerticalHasNone(t *testing.T) {
	s, _ := newTest(t, listMode(config.RandomList), 10)
	st := s.State()
	if st.Strip.First != 0 || len(st.Strip.Cells) != st.Layout.Count+1 {
		t.Errorf("first %d, %d cells", st.Strip.First, len(st.Strip.Cells))
	}
}

// A cell keeps its image from the moment the wide page can see it.
func TestSideCellsKeepImages(t *testing.T) {
	for _, mode := range []config.RandomMode{config.RandomList, config.RandomOnScreen} {
		s, clk := newTest(t, sidewaysMode(mode), 30)
		for range 4 {
			before := s.State()
			if !s.Spin() {
				t.Fatal("no spin")
			}
			during := s.State()
			for i := before.Strip.First; i < before.Strip.First+len(before.Strip.Cells); i++ {
				if a, b := item(t, before, i), item(t, during, i); a == 0 || a != b {
					t.Errorf("mode %v cell %d: %d, then %d", mode, i, a, b)
				}
			}
			after := spinToEndFrom(t, s, clk, during.Spin.Plan)
			for i := after.Strip.First; i < after.Strip.First+len(after.Strip.Cells); i++ {
				if i >= during.Strip.First+len(during.Strip.Cells) {
					break
				}
				if a, b := item(t, during, i), item(t, after, i); a != b {
					t.Errorf("mode %v cell %d: %d, then %d after the spin", mode, i, a, b)
				}
			}
		}
	}
}

func TestSideCellsDeleteWinner(t *testing.T) {
	s, clk := newTest(t, sidewaysMode(config.RandomList), 8)
	before := spinToEnd(t, s, clk)
	gone, ok := s.DeleteWinner()
	if !ok {
		t.Fatal("nothing deleted")
	}
	st := s.State()
	checkSides(t, st)
	_, last := st.Layout.Range(st.Strip.High)
	for i := before.Strip.First; i < before.Strip.First+len(before.Strip.Cells); i++ {
		was, is := item(t, before, i), item(t, st, i)
		switch {
		case i == before.Winner.Cell:
			if is != 0 {
				t.Errorf("winner cell shows %d", is)
			}
		case was == gone.ID && i > last:
			if is == gone.ID || is == 0 {
				t.Errorf("cell %d ahead shows %d after its image is deleted", i, is)
			}
		case was != is:
			t.Errorf("cell %d: %d, then %d", i, was, is)
		}
	}
}

func TestSideCellsFollowTheList(t *testing.T) {
	s, clk := newTest(t, sidewaysMode(config.RandomList), 12)
	spinToEnd(t, s, clk)
	if err := s.Remove(0); err != nil {
		t.Fatal(err)
	}
	st := s.State()
	checkSides(t, st)
	for k, c := range st.Strip.Cells {
		if !slices.ContainsFunc(st.Items, func(e Entry) bool { return e.ID == c.Item }) {
			t.Errorf("cell %d shows %d, not in the list", st.Strip.First+k, c.Item)
		}
	}
	s.Clear()
	for k, c := range s.State().Strip.Cells {
		if c.Item != 0 {
			t.Errorf("cell %d shows %d after Clear", k, c.Item)
		}
	}
}

func TestSideMarginMatchesPage(t *testing.T) {
	src, err := os.ReadFile("../../frontend/src/lib/overlay.ts")
	if err != nil {
		t.Fatal(err)
	}
	m := regexp.MustCompile(`export const SIDE_MARGIN = (\d+)`).FindSubmatch(src)
	if m == nil || string(m[1]) != strconv.Itoa(SideMargin) {
		t.Errorf("SIDE_MARGIN in overlay.ts is %q, want %d", m, SideMargin)
	}
}
