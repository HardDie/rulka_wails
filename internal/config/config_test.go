package config

import (
	"math"
	"os"
	"reflect"
	"testing"
)

const eps = 1e-6

func near(a, b float64) bool { return math.Abs(a-b) < eps }

// approxEqual compares two values field by field with float tolerance.
func approxEqual(a, b reflect.Value) bool {
	switch a.Kind() {
	case reflect.Float64:
		return near(a.Float(), b.Float())
	case reflect.Struct:
		for i := 0; i < a.NumField(); i++ {
			if !approxEqual(a.Field(i), b.Field(i)) {
				return false
			}
		}
		return true
	case reflect.Slice:
		if a.Len() != b.Len() {
			return false
		}
		for i := 0; i < a.Len(); i++ {
			if !approxEqual(a.Index(i), b.Index(i)) {
				return false
			}
		}
		return true
	default:
		return reflect.DeepEqual(a.Interface(), b.Interface())
	}
}

func assertApprox(t *testing.T, got, want Config) {
	t.Helper()
	if !approxEqual(reflect.ValueOf(got), reflect.ValueOf(want)) {
		t.Fatalf("configs differ\n got: %+v\nwant: %+v", got, want)
	}
}

func TestDefaultMatchesRulkaModuleDefault(t *testing.T) {
	data, err := os.ReadFile("testdata/rulka-module-default.json")
	if err != nil {
		t.Fatal(err)
	}
	got, err := Decode(data)
	if err != nil {
		t.Fatal(err)
	}
	assertApprox(t, got, Default())
}

func TestDefaultValues(t *testing.T) {
	d := Default()
	checks := []struct {
		name      string
		got, want float64
	}{
		{"cellWidth", d.CellWidth, 1000},
		{"cellHeight", d.CellHeight, 196},
		{"cellGap", d.CellGap, 10},
		{"moveSpeed", d.MoveSpeed, 2000},
		{"acceleration", d.Acceleration, 800},
		{"evenMoveTimer", d.EvenMoveTimer, 2},
		{"decceleration", d.Deceleration, 300},
		{"coverage", d.ArrowConfig.CellCoverage, 0.5},
		{"pivot", d.ArrowConfig.Pivot, 0.85},
		{"attach", d.ArrowConfig.CellAttachPoint, 0.6},
		{"padding", d.ImageParameters.Padding.Left, 15},
		{"field", d.FieldSize.Top, 10},
		{"rotation", d.StartRotation, 0},
	}
	for _, c := range checks {
		if !near(c.got, c.want) {
			t.Errorf("%s = %v, want %v", c.name, c.got, c.want)
		}
	}
	if d.RandomMode != RandomOnScreen || d.CellMode != CellDefault {
		t.Errorf("modes = %v %v", d.RandomMode, d.CellMode)
	}
	if d.ImageParameters.ImageFill != FillPreserveAspect || !d.ImageParameters.PreserveAspect {
		t.Errorf("image fill = %+v", d.ImageParameters)
	}
	if !reflect.DeepEqual(d.ArrowsPresence, []bool{false, true}) {
		t.Errorf("arrows = %v", d.ArrowsPresence)
	}
	if len(d.CustomSprites) != 5 || len(d.CustomSounds) != 4 {
		t.Errorf("sprites %d sounds %d", len(d.CustomSprites), len(d.CustomSounds))
	}
	bg, ok := d.Sprite(SpriteBackground)
	if !ok || bg.OuterColor != RGB(0x26, 0xb6, 0x33) || bg.InnerColor != RGB(0x12, 0x12, 0x12) {
		t.Errorf("background sprite = %+v", bg)
	}
	snd, ok := d.Sound(SoundRollWinner)
	if !ok || snd.Volume != 1 {
		t.Errorf("winner sound = %+v", snd)
	}
}

func TestConstructorValues(t *testing.T) {
	c := Constructor()
	if c.CellWidth != 1200 || c.CellHeight != 200 || c.CellGap != 0 ||
		c.MoveSpeed != 800 || c.Acceleration != 1000 || c.EvenMoveTimer != 4 ||
		c.Deceleration != 650 || c.RandomMode != FullRandom {
		t.Errorf("constructor = %+v", c)
	}
	if c.ArrowConfig != (ArrowConfig{CellCoverage: 0.4, Pivot: 0.75, CellAttachPoint: 0.35}) {
		t.Errorf("arrow = %+v", c.ArrowConfig)
	}
	if c.ImageParameters.ImageFill != FillNativeSize || c.ImageParameters.Padding != uniform(10) {
		t.Errorf("image = %+v", c.ImageParameters)
	}
	if !reflect.DeepEqual(c.ArrowsPresence, []bool{true, true}) {
		t.Errorf("arrows = %v", c.ArrowsPresence)
	}
}

func TestLookupMissing(t *testing.T) {
	c := Constructor()
	if _, ok := c.Sprite("NOPE"); ok {
		t.Error("sprite found")
	}
	if _, ok := c.Sound("NOPE"); ok {
		t.Error("sound found")
	}
}

func TestCloneIsDeep(t *testing.T) {
	a := Default()
	b := a.Clone()
	b.ArrowsPresence[0] = true
	b.CustomSounds[0].Volume = 0
	b.CustomSprites[0].FilePath = "x"
	if a.ArrowsPresence[0] || a.CustomSounds[0].Volume != 1 || a.CustomSprites[0].FilePath != "" {
		t.Fatal("clone shares memory")
	}
}

func TestClampLimits(t *testing.T) {
	low := Default()
	low.CellWidth, low.CellHeight, low.CellGap = -5, 0, -1
	low.MoveSpeed, low.Acceleration, low.EvenMoveTimer, low.Deceleration = 0, -1, -1, 0
	low.ArrowConfig = ArrowConfig{CellCoverage: 0, Pivot: -1, CellAttachPoint: -1}
	low.FieldSize = uniform(-1)
	low.ImageParameters.Padding = uniform(math.NaN())
	c := low.Clamp()
	want := []float64{1, 1, 0, 1, 0, 0, 1, 0.01, 0, 0, 0, 0}
	got := []float64{c.CellWidth, c.CellHeight, c.CellGap, c.MoveSpeed, c.Acceleration,
		c.EvenMoveTimer, c.Deceleration, c.ArrowConfig.CellCoverage, c.ArrowConfig.Pivot,
		c.ArrowConfig.CellAttachPoint, c.FieldSize.Left, c.ImageParameters.Padding.Top}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("low clamp = %v, want %v", got, want)
	}

	high := Default()
	high.CellWidth, high.CellHeight, high.CellGap = 5000, 5000, 5000
	high.MoveSpeed, high.Acceleration, high.EvenMoveTimer, high.Deceleration = 1e5, 1e5, 1e5, math.Inf(1)
	high.ArrowConfig = ArrowConfig{CellCoverage: 2, Pivot: 2, CellAttachPoint: 20}
	high.FieldSize = uniform(1e4)
	high.ImageParameters.Padding = uniform(1e4)
	c = high.Clamp()
	want = []float64{1600, 900, 1600, 9999, 9999, 999, 9999, 1, 1, 10, 800, 500, 500, 250}
	got = []float64{c.CellWidth, c.CellHeight, c.CellGap, c.MoveSpeed, c.Acceleration,
		c.EvenMoveTimer, c.Deceleration, c.ArrowConfig.CellCoverage, c.ArrowConfig.Pivot,
		c.ArrowConfig.CellAttachPoint, c.FieldSize.Right, c.FieldSize.Bottom,
		c.ImageParameters.Padding.Left, c.ImageParameters.Padding.Top}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("high clamp = %v, want %v", got, want)
	}
}

func TestClampKeepsValidAndDoesNotMutate(t *testing.T) {
	d := Default()
	assertApprox(t, d.Clamp(), d)
	d.ArrowsPresence[0] = true
	d.CellWidth = 1e6
	_ = d.Clamp()
	if d.CellWidth != 1e6 {
		t.Fatal("Clamp mutated receiver")
	}
}

func TestClampEnums(t *testing.T) {
	c := Default()
	c.RandomMode, c.CellMode, c.ImageParameters.ImageFill = 4, 3, 3
	c = c.Clamp()
	if c.RandomMode != RandomOnScreen || c.CellMode != CellDefault || c.ImageParameters.ImageFill != FillPreserveAspect {
		t.Errorf("enums = %v %v %v", c.RandomMode, c.CellMode, c.ImageParameters.ImageFill)
	}
	c.RandomMode, c.CellMode, c.ImageParameters.ImageFill = -1, -1, -1
	c = c.Clamp()
	if c.RandomMode != RandomOnScreen || c.CellMode != CellDefault || c.ImageParameters.ImageFill != FillPreserveAspect {
		t.Errorf("negative enums = %v %v %v", c.RandomMode, c.CellMode, c.ImageParameters.ImageFill)
	}
	c.RandomMode, c.CellMode, c.ImageParameters.ImageFill = CycledRandomList, CellClosed, FillFull
	c = c.Clamp()
	if c.RandomMode != CycledRandomList || c.CellMode != CellClosed || c.ImageParameters.ImageFill != FillFull {
		t.Errorf("valid enums changed")
	}
}

func TestClampArrowsPresence(t *testing.T) {
	cases := []struct{ in, want []bool }{
		{nil, []bool{true, true}},
		{[]bool{false}, []bool{false, true}},
		{[]bool{false, false, true}, []bool{false, false}},
	}
	for _, tc := range cases {
		c := Default()
		c.ArrowsPresence = tc.in
		if got := c.Clamp().ArrowsPresence; !reflect.DeepEqual(got, tc.want) {
			t.Errorf("%v -> %v, want %v", tc.in, got, tc.want)
		}
	}
}

func TestClampCustomElements(t *testing.T) {
	c := Constructor()
	c.CustomSounds = []Sound{{ElementID: "ARROW_STOP_IMG", Volume: 3}, {ElementID: SoundArrow, Volume: -1}}
	c.CustomSprites = []Sprite{{ElementID: SpriteCellOdd, FilePath: "a.png",
		InnerColor: Color{R: 2, G: -1, B: 0.5, A: 9}}}
	c = c.Clamp()
	if len(c.CustomSounds) != 5 || c.CustomSounds[0].Volume != 1 || c.CustomSounds[1].Volume != 0 {
		t.Errorf("sounds = %+v", c.CustomSounds)
	}
	if len(c.CustomSprites) != 5 || c.CustomSprites[0].FilePath != "a.png" {
		t.Errorf("sprites = %+v", c.CustomSprites)
	}
	if c.CustomSprites[0].InnerColor != (Color{R: 1, G: 0, B: 0.5, A: 1}) {
		t.Errorf("color = %+v", c.CustomSprites[0].InnerColor)
	}
	for _, id := range []string{SpriteBackground, SpriteArrowLeft} {
		if _, ok := c.Sprite(id); !ok {
			t.Errorf("missing %s", id)
		}
	}
}

func TestNormalizeRotation(t *testing.T) {
	cases := map[float64]float64{
		0: 0, 90: 90, 89.99998: 90, 180: 180, 270: 270, 360: 0, 450: 90,
		-90: 270, -0.0001: 0, 44: 0, 46: 90, math.NaN(): 0, math.Inf(1): 0,
	}
	for in, want := range cases {
		got := NormalizeRotation(in)
		if got != want || math.Signbit(got) {
			t.Errorf("NormalizeRotation(%v) = %v, want %v", in, got, want)
		}
	}
}

func TestEffectiveCellSize(t *testing.T) {
	c := Default()
	c.CellWidth, c.CellHeight = 50, 10
	if c.EffectiveCellWidth() != 100 || c.EffectiveCellHeight() != 30 {
		t.Errorf("floors = %v %v", c.EffectiveCellWidth(), c.EffectiveCellHeight())
	}
	c.CellWidth, c.CellHeight = 1000, 196
	if c.EffectiveCellWidth() != 1000 || c.EffectiveCellHeight() != 196 {
		t.Errorf("pass-through = %v %v", c.EffectiveCellWidth(), c.EffectiveCellHeight())
	}
}

func TestCellsCount(t *testing.T) {
	d := Default()
	if n := d.CellsCount(1020); n != 5 {
		t.Errorf("CellsCount(1020) = %d, want 5", n)
	}
	// Rotated field (Mechanics: 1366 long gives 7 cells of 187).
	if n := d.CellsCount(1366); n != 7 {
		t.Errorf("CellsCount(1366) = %d, want 7", n)
	}
	// Half to even: 250 / (40 + 10) ... 2.5 -> 2.
	c := d
	c.CellHeight, c.CellGap = 40, 10
	if n := c.CellsCount(125); n != 2 {
		t.Errorf("half-to-even = %d, want 2", n)
	}
}

func TestWithCellsCount(t *testing.T) {
	d := Default()
	if h := d.WithCellsCount(1366, 7).CellHeight; h != 187 {
		t.Errorf("height for 7 = %v, want 187", h)
	}
	if h := d.WithCellsCount(1020, 5).CellHeight; h != 196 {
		t.Errorf("height for 5 = %v, want 196", h)
	}
	if h := d.WithCellsCount(1020, 0).CellHeight; h != 1020 {
		t.Errorf("n clamps to 1: %v", h)
	}
	if h := d.WithCellsCount(1980, 500).CellHeight; h != 10 {
		t.Errorf("n clamps to 99: %v", h)
	}
	if d.CellHeight != 196 {
		t.Fatal("receiver mutated")
	}
}
