// Package config holds the Image Roulette settings model.
//
// Field names, JSON keys, defaults and limits follow Rulka's RouletteConfig.
// See docs/wiki/Config.md and docs/architecture/003-config-storage.md.
package config

// RandomMode is Rulka's RouletteRandomMode, stored as allowDuplicates.
type RandomMode int

// Random modes.
const (
	FullRandom RandomMode = iota
	RandomOnScreen
	RandomList
	CycledRandomList
)

// CellMode is Rulka's RouletteConfig.RouletteCellMode.
type CellMode int

// Cell modes of the port: Default and Closed.
// Alternate (1) is removed (ADR 017); RepeatEven (3) was never offered.
// Clamp turns both into CellDefault.
const (
	CellDefault   CellMode = 0
	CellAlternate CellMode = 1
	CellClosed    CellMode = 2
)

// ImageFill is Rulka's ImageParameters.ImageFill.
type ImageFill int

// Image fill modes.
const (
	FillNativeSize ImageFill = iota
	FillPreserveAspect
	FillFull
)

// Style is the look of the work window and the OBS page (ADR 026).
// It is the port's own field; Rulka's JSON has no such key.
type Style string

// Styles.
const (
	StyleRulka  Style = "rulka"
	StyleSwitch Style = "switch"
)

// Element IDs of the custom sprites.
const (
	SpriteBackground = "SPRITE_BACKGROUND_IMG"
	SpriteCellEven   = "SPRITE_CELL_EVEN_IMG"
	SpriteCellOdd    = "SPRITE_CELL_ODD_IMG"
	SpriteArrowLeft  = "SPRITE_ARROW_LEFT_IMG"
	SpriteArrowRight = "SPRITE_ARROW_RIGHT_IMG"
)

// Element IDs of the custom sounds.
const (
	SoundArrow      = "ARROW_SOUND_IMG"
	SoundRollMusic  = "ROLL_MUSIC_IMG"
	SoundRollWinner = "ROLL_WINNER_IMG"
	SoundBackground = "BACKGROUND_MUSIC_IMG"
	SoundStopClick  = "SOUND_BUTTON_STOP_CLICK_IMG"
)

// FileSounds are the sounds that may play a file of the user's (ADR 022).
// The roll sound has no clip in the module, so it is not offered.
var FileSounds = []string{SoundBackground, SoundArrow, SoundRollWinner, SoundStopClick}

// SoundExtensions are the sound file types the picker offers.
var SoundExtensions = []string{".mp3", ".wav", ".ogg"}

// Arrow indexes into Config.ArrowsPresence.
const (
	ArrowLeft  = 0
	ArrowRight = 1
)

// Color is a Unity Color: floats 0–1.
type Color struct {
	R float64 `json:"r"`
	G float64 `json:"g"`
	B float64 `json:"b"`
	A float64 `json:"a"`
}

// RGB returns an opaque color from 0–255 channels.
func RGB(r, g, b uint8) Color {
	return Color{R: float64(r) / 255, G: float64(g) / 255, B: float64(b) / 255, A: 1}
}

// ContentSize is Rulka's ContentSize: margins in pixels.
type ContentSize struct {
	Left   float64 `json:"left"`
	Right  float64 `json:"right"`
	Top    float64 `json:"top"`
	Bottom float64 `json:"bottom"`
}

// ArrowConfig is Rulka's ArrowConfig. Values are fractions, the UI shows percent.
type ArrowConfig struct {
	CellCoverage    float64 `json:"cellCoverage"`
	Pivot           float64 `json:"pivot"`
	CellAttachPoint float64 `json:"cellAttachPoint"`
	IsOn            bool    `json:"isOn"`
}

// ImageParameters is Rulka's ImageParameters.
type ImageParameters struct {
	PreserveAspect bool        `json:"preserveAspect"`
	ImageFill      ImageFill   `json:"imageFill"`
	Filtration     bool        `json:"filtation"`
	Padding        ContentSize `json:"padding"`
}

// TextParameters is Rulka's TextParameters of a custom sprite.
type TextParameters struct {
	TextColor Color  `json:"textColor"`
	FontPath  string `json:"fontPath"`
}

// Sprite is Rulka's CustomImageData.
type Sprite struct {
	ElementID      string         `json:"elementID"`
	FilePath       string         `json:"filePath"`
	ShowElement    bool           `json:"showElement"`
	InnerColor     Color          `json:"innerColor"`
	OuterColor     Color          `json:"outerColor"`
	TextParameters TextParameters `json:"textParameters"`
}

// Sound is Rulka's CustomAudioData.
type Sound struct {
	ElementID   string  `json:"elementID"`
	FilePath    string  `json:"filePath"`
	ShowElement bool    `json:"showElement"`
	Volume      float64 `json:"volume"`
}

// Config is the image module's part of Rulka's RouletteConfig.
type Config struct {
	CellWidth       float64         `json:"cellWidth"`
	CellHeight      float64         `json:"cellHeight"`
	CellGap         float64         `json:"cellGap"`
	MoveSpeed       float64         `json:"moveSpeed"`
	Acceleration    float64         `json:"acceleration"`
	EvenMoveTimer   float64         `json:"evenMoveTimer"`
	Deceleration    float64         `json:"decceleration"`
	RandomMode      RandomMode      `json:"allowDuplicates"`
	CellMode        CellMode        `json:"cellMode"`
	ArrowConfig     ArrowConfig     `json:"arrowConfig"`
	ArrowsPresence  []bool          `json:"arrowsPresence"`
	ImageParameters ImageParameters `json:"imageParameters"`
	StartRotation   float64         `json:"startRotation"`
	FieldSize       ContentSize     `json:"fieldSize"`
	CustomSounds    []Sound         `json:"customSounds"`
	CustomSprites   []Sprite        `json:"customSprites"`
	RecentTextName  string          `json:"recentTextName"`
	Style           Style           `json:"style"`
}

func uniform(v float64) ContentSize {
	return ContentSize{Left: v, Right: v, Top: v, Bottom: v}
}

// Constructor returns the values of `new RouletteConfig()`.
// They fill every field a JSON file leaves out.
func Constructor() Config {
	return Config{
		CellWidth:     1200,
		CellHeight:    200,
		CellGap:       0,
		MoveSpeed:     800,
		Acceleration:  1000,
		EvenMoveTimer: 4,
		Deceleration:  650,
		RandomMode:    FullRandom,
		CellMode:      CellDefault,
		ArrowConfig: ArrowConfig{
			CellCoverage:    0.4,
			Pivot:           0.75,
			CellAttachPoint: 0.35,
		},
		ArrowsPresence: []bool{true, true},
		ImageParameters: ImageParameters{
			PreserveAspect: true,
			ImageFill:      FillNativeSize,
			Padding:        uniform(10),
		},
		FieldSize:     uniform(10),
		CustomSounds:  []Sound{},
		CustomSprites: []Sprite{},
		Style:         StyleRulka,
	}
}

// Default returns the module defaults (ImageRouletteConfigurator.defaultConfig).
func Default() Config {
	c := Constructor()
	c.CellWidth = 1000
	c.CellHeight = 196
	c.CellGap = 10
	c.MoveSpeed = 2000
	c.Acceleration = 800
	c.EvenMoveTimer = 2
	c.Deceleration = 300
	c.RandomMode = RandomOnScreen
	c.ArrowConfig = ArrowConfig{CellCoverage: 0.5, Pivot: 0.85, CellAttachPoint: 0.6}
	c.ArrowsPresence = []bool{false, true}
	c.ImageParameters.ImageFill = FillPreserveAspect
	c.ImageParameters.Padding = uniform(15)
	c.CustomSounds = DefaultSounds()
	c.CustomSprites = DefaultSprites()
	return c
}

// DefaultSprites returns the module's default sprite entries.
func DefaultSprites() []Sprite {
	dark := RGB(0x12, 0x12, 0x12)
	cell := RGB(0x34, 0x87, 0x3b)
	grey := Color{R: 0.5, G: 0.5, B: 0.5, A: 1}
	white := Color{R: 1, G: 1, B: 1, A: 1}
	mk := func(id string, inner, outer Color) Sprite {
		return Sprite{
			ElementID:      id,
			InnerColor:     inner,
			OuterColor:     outer,
			TextParameters: TextParameters{TextColor: white},
		}
	}
	return []Sprite{
		mk(SpriteBackground, dark, RGB(0x26, 0xb6, 0x33)),
		mk(SpriteCellEven, dark, cell),
		mk(SpriteCellOdd, dark, cell),
		mk(SpriteArrowLeft, grey, white),
		mk(SpriteArrowRight, grey, white),
	}
}

// DefaultSounds returns the module's default sound entries.
func DefaultSounds() []Sound {
	ids := []string{SoundArrow, SoundRollMusic, SoundRollWinner, SoundBackground}
	out := make([]Sound, len(ids))
	for i, id := range ids {
		out[i] = Sound{ElementID: id, Volume: 1}
	}
	return out
}

// Clone returns a deep copy.
func (c Config) Clone() Config {
	c.ArrowsPresence = append([]bool(nil), c.ArrowsPresence...)
	c.CustomSounds = append([]Sound(nil), c.CustomSounds...)
	c.CustomSprites = append([]Sprite(nil), c.CustomSprites...)
	return c
}

// Sound returns the sound entry with the given ID.
func (c Config) Sound(id string) (Sound, bool) {
	for _, s := range c.CustomSounds {
		if s.ElementID == id {
			return s, true
		}
	}
	return Sound{}, false
}
