package fit

import (
	"math"
	"testing"

	"rulka_wails/internal/config"
	"rulka_wails/internal/content"
)

const eps = 1e-9

func near(a, b Rect) bool {
	return math.Abs(a.X-b.X) < eps && math.Abs(a.Y-b.Y) < eps &&
		math.Abs(a.W-b.W) < eps && math.Abs(a.H-b.H) < eps
}

func pad(l, r, t, b float64) config.ContentSize {
	return config.ContentSize{Left: l, Right: r, Top: t, Bottom: b}
}

func params(mode config.ImageFill, p config.ContentSize) config.ImageParameters {
	return config.ImageParameters{PreserveAspect: true, ImageFill: mode, Padding: p}
}

func TestSideways(t *testing.T) {
	cases := map[float64]bool{0: false, 90: true, 180: false, 270: true, 360: false, -90: true, 45: true}
	for deg, want := range cases {
		if got := Sideways(deg); got != want {
			t.Errorf("Sideways(%v) = %v, want %v", deg, got, want)
		}
	}
}

func TestView(t *testing.T) {
	cell := Size{W: 1000, H: 196}
	for _, tc := range []struct {
		rot  float64
		want Size
	}{
		{0, Size{1000, 196}},
		{90, Size{196, 1000}},
		{180, Size{1000, 196}},
		{270, Size{196, 1000}},
	} {
		if got := View(cell, tc.rot); got != tc.want {
			t.Errorf("View(%v) = %v, want %v", tc.rot, got, tc.want)
		}
	}
}

func TestBox(t *testing.T) {
	for _, tc := range []struct {
		name string
		view Size
		pad  config.ContentSize
		want Rect
	}{
		{"defaults", Size{1000, 196}, pad(15, 15, 15, 15), Rect{15, 15, 970, 166}},
		{"no padding", Size{1000, 196}, pad(0, 0, 0, 0), Rect{0, 0, 1000, 196}},
		{"asymmetric", Size{1000, 196}, pad(40, 0, 0, 20), Rect{40, 0, 960, 176}},
		{"sideways view", Size{196, 1000}, pad(20, 0, 0, 40), Rect{20, 0, 176, 960}},
		// Rulka would draw a mirrored image; the port draws nothing.
		{"padding larger than cell", Size{100, 30}, pad(15, 15, 250, 250), Rect{15, 15, 70, 0}},
		{"uneven overflow", Size{100, 30}, pad(400, 0, 0, 0), Rect{250, 0, 0, 30}},
	} {
		if got := Box(tc.view, tc.pad); !near(got, tc.want) {
			t.Errorf("%s: Box = %+v, want %+v", tc.name, got, tc.want)
		}
	}
}

func TestPlace(t *testing.T) {
	box := Rect{15, 15, 970, 166} // defaults, 0°
	for _, tc := range []struct {
		name string
		box  Rect
		img  Size
		mode config.ImageFill
		want Rect
	}{
		{"contain landscape", box, Size{600, 400}, config.FillPreserveAspect, Rect{375.5, 15, 249, 166}},
		{"contain portrait", box, Size{300, 450}, config.FillPreserveAspect,
			Rect{500 - 166.0/3, 15, 332.0 / 3, 166}},
		{"contain wide", box, Size{2000, 100}, config.FillPreserveAspect, Rect{15, 73.75, 970, 48.5}},
		{"contain scales up", box, Size{20, 10}, config.FillPreserveAspect, Rect{334, 15, 332, 166}},
		{"contain same ratio", Rect{0, 0, 200, 100}, Size{20, 10}, config.FillPreserveAspect, Rect{0, 0, 200, 100}},
		{"native fits", box, Size{100, 50}, config.FillNativeSize, Rect{450, 73, 100, 50}},
		{"native exact fit", box, Size{970, 166}, config.FillNativeSize, box},
		{"native too tall", box, Size{600, 400}, config.FillNativeSize, Rect{375.5, 15, 249, 166}},
		{"native too wide", box, Size{2000, 100}, config.FillNativeSize, Rect{15, 73.75, 970, 48.5}},
		{"full", box, Size{600, 400}, config.FillFull, box},
		{"full small", box, Size{10, 10}, config.FillFull, box},
		{"empty image", box, Size{0, 0}, config.FillFull, Rect{500, 98, 0, 0}},
		{"zero height image", box, Size{10, 0}, config.FillPreserveAspect, Rect{500, 98, 0, 0}},
		{"zero box height", Rect{15, 15, 70, 0}, Size{10, 10}, config.FillPreserveAspect, Rect{50, 15, 0, 0}},
		{"zero box both", Rect{50, 15, 0, 0}, Size{10, 10}, config.FillNativeSize, Rect{50, 15, 0, 0}},
	} {
		if got := Place(tc.box, tc.img, tc.mode); !near(got, tc.want) {
			t.Errorf("%s: Place = %+v, want %+v", tc.name, got, tc.want)
		}
	}
}

// TestCellRotated covers the 90/180/270 cases of the reference captures:
// 600×400 and 300×450 images, padding 15, cells of 1000×196 (0°, 180°)
// and 1000×187 (90°, 270°, after the recount).
func TestCellRotated(t *testing.T) {
	p15 := pad(15, 15, 15, 15)
	land, port := Size{600, 400}, Size{300, 450}
	upright, sideways := Size{1000, 196}, Size{1000, 187}
	for _, tc := range []struct {
		name string
		cell Size
		rot  float64
		img  Size
		p    config.ImageParameters
		want Rect
	}{
		{"0 landscape", upright, 0, land, params(config.FillPreserveAspect, p15), Rect{375.5, 15, 249, 166}},
		{"180 landscape", upright, 180, land, params(config.FillPreserveAspect, p15), Rect{375.5, 15, 249, 166}},
		{"90 landscape", sideways, 90, land, params(config.FillPreserveAspect, p15),
			Rect{15, 500 - 157.0/3, 157, 314.0 / 3}},
		{"270 landscape", sideways, 270, land, params(config.FillPreserveAspect, p15),
			Rect{15, 500 - 157.0/3, 157, 314.0 / 3}},
		{"90 portrait", sideways, 90, port, params(config.FillPreserveAspect, p15),
			Rect{15, 500 - 117.75, 157, 235.5}},
		{"90 full", sideways, 90, land, params(config.FillFull, p15), Rect{15, 15, 157, 970}},
		{"270 full", sideways, 270, port, params(config.FillFull, p15), Rect{15, 15, 157, 970}},
		{"90 native fits", sideways, 90, Size{100, 300}, params(config.FillNativeSize, p15),
			Rect{43.5, 350, 100, 300}},
		{"90 native too wide", sideways, 90, Size{200, 100}, params(config.FillNativeSize, p15),
			Rect{15, 460.75, 157, 78.5}},
		{"0 native would fit sideways only", upright, 0, Size{100, 300}, params(config.FillNativeSize, p15),
			Rect{500 - 166.0/6, 15, 166.0 / 3, 166}},
		{"90 padding stays upright", Size{1000, 196}, 90, Size{0, 0}, params(config.FillFull, pad(20, 0, 0, 40)),
			Rect{108, 480, 0, 0}},
		{"180 padding stays upright", Size{1000, 196}, 180, land, params(config.FillFull, pad(20, 0, 0, 40)),
			Rect{20, 0, 980, 156}},
		{"270 asymmetric full", Size{1000, 196}, 270, land, params(config.FillFull, pad(20, 0, 0, 40)),
			Rect{20, 0, 176, 960}},
	} {
		if got := Cell(tc.cell, tc.rot, tc.img, tc.p); !near(got, tc.want) {
			t.Errorf("%s: Cell = %+v, want %+v", tc.name, got, tc.want)
		}
	}
}

func TestCellSize(t *testing.T) {
	c := config.Default()
	if got := CellSize(c); got != (Size{1000, 196}) {
		t.Errorf("CellSize(defaults) = %v", got)
	}
	c.CellWidth, c.CellHeight = 1, 1
	if got := CellSize(c); got != (Size{config.CellWidthFloor, config.CellHeightFloor}) {
		t.Errorf("CellSize(floored) = %v", got)
	}
}

func TestItemSize(t *testing.T) {
	if got := ItemSize(content.Item{Width: 1600, Height: 900}); got != (Size{1600, 900}) {
		t.Errorf("ItemSize = %v", got)
	}
}

func TestForItem(t *testing.T) {
	it := content.Item{Name: "01", Width: 600, Height: 400}
	c := config.Default()
	if got, want := ForItem(c, it), (Rect{375.5, 15, 249, 166}); !near(got, want) {
		t.Errorf("ForItem(defaults) = %+v, want %+v", got, want)
	}
	c.StartRotation, c.CellHeight = 90, 187
	if got, want := ForItem(c, it), (Rect{15, 500 - 157.0/3, 157, 314.0 / 3}); !near(got, want) {
		t.Errorf("ForItem(90°) = %+v, want %+v", got, want)
	}
	c.ImageParameters.ImageFill = config.FillFull
	if got, want := ForItem(c, it), (Rect{15, 15, 157, 970}); !near(got, want) {
		t.Errorf("ForItem(90°, Full) = %+v, want %+v", got, want)
	}
}
