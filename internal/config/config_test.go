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
	bg := d.CustomSprites[0]
	if bg.ElementID != SpriteBackground || bg.OuterColor != RGB(0x26, 0xb6, 0x33) || bg.InnerColor != RGB(0x12, 0x12, 0x12) {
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

func TestFileSoundOK(t *testing.T) {
	cases := []struct {
		id, path string
		want     bool
	}{
		{SoundBackground, "/music/a.mp3", true},
		{SoundArrow, `C:\sounds\tick.WAV`, true},
		{SoundRollWinner, "win.ogg", true},
		{SoundStopClick, "stop.Ogg", true},
		{SoundRollMusic, "roll.mp3", false},
		{"UNKNOWN", "a.mp3", false},
		{SoundArrow, "tick.flac", false},
		{SoundArrow, "mp3", false},
		{SoundArrow, "", false},
	}
	for _, tc := range cases {
		if got := FileSoundOK(tc.id, tc.path); got != tc.want {
			t.Errorf("FileSoundOK(%s, %q) = %v", tc.id, tc.path, got)
		}
	}
}

func TestSoundFile(t *testing.T) {
	c := Default()
	if _, ok := c.SoundFile(SoundArrow); ok {
		t.Error("default arrow has a file")
	}
	c.CustomSounds[0].FilePath = "/s/tick.mp3"
	if p, ok := c.SoundFile(SoundArrow); !ok || p != "/s/tick.mp3" {
		t.Errorf("arrow file = %q %v", p, ok)
	}
	c.CustomSounds[0].FilePath = "/s/tick.txt"
	if _, ok := c.SoundFile(SoundArrow); ok {
		t.Error("a .txt file is served")
	}
	if _, ok := c.SoundFile("NOPE"); ok {
		t.Error("unknown sound has a file")
	}
}

func TestLookupMissing(t *testing.T) {
	c := Constructor()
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
	low.FieldSize = uniform(-1)
	low.ImageParameters.Padding = uniform(math.NaN())
	c := low.Clamp()
	want := []float64{1, 1, 0, 1, 0, 0, 1, 0, 0}
	got := []float64{c.CellWidth, c.CellHeight, c.CellGap, c.MoveSpeed, c.Acceleration,
		c.EvenMoveTimer, c.Deceleration, c.FieldSize.Left, c.ImageParameters.Padding.Top}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("low clamp = %v, want %v", got, want)
	}

	high := Default()
	high.CellWidth, high.CellHeight, high.CellGap = 5000, 5000, 5000
	high.MoveSpeed, high.Acceleration, high.EvenMoveTimer, high.Deceleration = 1e5, 1e5, 1e5, math.Inf(1)
	high.FieldSize = uniform(1e4)
	high.ImageParameters.Padding = uniform(1e4)
	c = high.Clamp()
	want = []float64{1600, 900, 1600, 9999, 9999, 999, 9999, 800, 500, 500, 250}
	got = []float64{c.CellWidth, c.CellHeight, c.CellGap, c.MoveSpeed, c.Acceleration,
		c.EvenMoveTimer, c.Deceleration, c.FieldSize.Right, c.FieldSize.Bottom,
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
	// Alternate is removed (ADR 017 §12): it loads as Default.
	c.CellMode = CellAlternate
	if got := c.Clamp().CellMode; got != CellDefault {
		t.Errorf("Alternate -> %v, want Default", got)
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

// Arrow size (P7.3): kept inside 1–100 %, clamped outside; the other
// arrow fields are always the module defaults.
func TestClampArrowSize(t *testing.T) {
	for _, tc := range []struct{ in, want float64 }{
		{0.5, 0.5}, {0.01, 0.01}, {1, 1}, {0.37, 0.37},
		{0, 0.01}, {-2, 0.01}, {math.NaN(), 0.01}, {math.Inf(-1), 0.01},
		{1.5, 1}, {math.Inf(1), 1},
	} {
		c := Default()
		c.ArrowConfig = ArrowConfig{CellCoverage: tc.in, Pivot: 0.1, CellAttachPoint: 7, IsOn: true}
		got := c.Clamp().ArrowConfig
		want := ArrowConfig{CellCoverage: tc.want, Pivot: 0.85, CellAttachPoint: 0.6}
		if got != want {
			t.Errorf("%v -> %+v, want %+v", tc.in, got, want)
		}
	}
}

func TestClampCustomElements(t *testing.T) {
	c := Constructor()
	c.CustomSounds = []Sound{
		{ElementID: "SOUND_BUTTON_STOP_CLICK_IMG", FilePath: "stop.wav", ShowElement: true, Volume: 3},
		{ElementID: SoundArrow, FilePath: "C:/tick.mp3", Volume: -1},
		{ElementID: SoundRollWinner, FilePath: "win.flac", Volume: 0.25},
		{ElementID: SoundRollMusic, FilePath: "roll.mp3", Volume: 1},
	}
	c.CustomSprites = []Sprite{{ElementID: SpriteCellOdd, FilePath: "a.png",
		InnerColor: Color{R: 2, G: -1, B: 0.5, A: 9}}, {ElementID: "UNKNOWN_IMG"}}
	c = c.Clamp()
	// Sounds: volumes clamped and kept, defaults appended. Files are kept
	// on the offered sounds with a known type only (ADR 022).
	if len(c.CustomSounds) != 5 {
		t.Fatalf("sounds = %+v", c.CustomSounds)
	}
	for i, want := range []struct {
		volume float64
		file   string
	}{{1, "stop.wav"}, {0, "C:/tick.mp3"}, {0.25, ""}, {1, ""}} {
		s := c.CustomSounds[i]
		if s.FilePath != want.file || s.Volume != want.volume {
			t.Errorf("sound %d = %+v, want volume %v and file %q", i, s, want.volume, want.file)
		}
	}
	if !c.CustomSounds[0].ShowElement {
		t.Error("showElement of a sound changed")
	}
	// Sprites: always the module defaults (no colors, no files).
	if !reflect.DeepEqual(c.CustomSprites, DefaultSprites()) {
		t.Errorf("sprites = %+v", c.CustomSprites)
	}
}

// An old file with Rulka customizations loads as the port's defaults
// for every removed feature (ADR 017 §12); kept settings survive.
func TestDecodeForcesRemovedFeatures(t *testing.T) {
	old := `{
	  "cellWidth": 900,
	  "cellMode": 1,
	  "arrowConfig": {"cellCoverage": 0.2, "pivot": 0.1, "cellAttachPoint": 3, "isOn": true},
	  "arrowsPresence": [true, false],
	  "customSounds": [
	    {"elementID": "ARROW_SOUND_IMG", "filePath": "D:/sounds/tick.wav", "showElement": true, "volume": 0.4},
	    {"elementID": "BACKGROUND_MUSIC_IMG", "filePath": "D:/music.mp3", "volume": 0}
	  ],
	  "customSprites": [
	    {"elementID": "SPRITE_BACKGROUND_IMG", "filePath": "D:/bg.png", "showElement": true,
	     "innerColor": {"r": 1, "g": 0, "b": 0, "a": 1}, "outerColor": {"r": 0, "g": 0, "b": 1, "a": 0.5},
	     "textParameters": {"textColor": {"r": 0, "g": 1, "b": 0, "a": 1}, "fontPath": "D:/font.ttf"}},
	    {"elementID": "SPRITE_ARROW_RIGHT_IMG", "outerColor": {"r": 1, "g": 1, "b": 0, "a": 1}}
	  ]
	}`
	c, err := Decode([]byte(old))
	if err != nil {
		t.Fatal(err)
	}
	if c.CellMode != CellDefault {
		t.Errorf("cellMode = %v, want Default", c.CellMode)
	}
	// The size is kept (P7.3); pivot, attach point and isOn are forced.
	if want := (ArrowConfig{CellCoverage: 0.2, Pivot: 0.85, CellAttachPoint: 0.6}); c.ArrowConfig != want {
		t.Errorf("arrowConfig = %+v, want %+v", c.ArrowConfig, want)
	}
	if !reflect.DeepEqual(c.CustomSprites, DefaultSprites()) {
		t.Errorf("sprites = %+v", c.CustomSprites)
	}
	// Sound files are kept again (ADR 022).
	if s, _ := c.Sound(SoundArrow); s.FilePath != "D:/sounds/tick.wav" {
		t.Errorf("arrow file = %q", s.FilePath)
	}
	if s, _ := c.Sound(SoundArrow); s.Volume != 0.4 {
		t.Errorf("arrow volume = %v, want 0.4", s.Volume)
	}
	if s, _ := c.Sound(SoundBackground); s.Volume != 0 {
		t.Errorf("music volume = %v, want 0", s.Volume)
	}
	if c.CellWidth != 900 || !reflect.DeepEqual(c.ArrowsPresence, []bool{true, false}) {
		t.Errorf("kept fields = %v %v", c.CellWidth, c.ArrowsPresence)
	}
	// Saving writes the forced values: a second load is the same.
	data, err := Encode(c)
	if err != nil {
		t.Fatal(err)
	}
	again, err := Decode(data)
	if err != nil {
		t.Fatal(err)
	}
	assertApprox(t, again, c)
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
	// Rotated field: 1366 long gives 7 cells of 187.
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
