package config

import "math"

// Input limits, as in Rulka's UI fields (UIDataReader clamps on input).
const (
	CellWidthMin, CellWidthMax         = 1, 1600
	CellHeightMin, CellHeightMax       = 1, 900
	CellGapMin, CellGapMax             = 0, 1600
	MoveSpeedMin, MoveSpeedMax         = 1, 9999
	AccelerationMin, AccelerationMax   = 0, 9999
	EvenMoveTimerMin, EvenMoveTimerMax = 0, 999
	DecelerationMin, DecelerationMax   = 1, 9999

	ArrowCoverageMin, ArrowCoverageMax = 0.01, 1
	ArrowPivotMin, ArrowPivotMax       = 0, 1
	ArrowAttachMin, ArrowAttachMax     = 0, 10

	FieldSideMax, FieldTopMax     = 800, 500
	PaddingSideMax, PaddingTopMax = 500, 250

	CellCountMin, CellCountMax = 1, 99

	// Getter floors: RouletteConfig.CellWidth and CellHeight.
	CellWidthFloor  = 100
	CellHeightFloor = 30
)

func clamp(v, lo, hi float64) float64 {
	if math.IsNaN(v) || v < lo {
		return lo
	}
	if v > hi {
		return hi
	}
	return v
}

func clampSize(s ContentSize, side, top float64) ContentSize {
	return ContentSize{
		Left:   clamp(s.Left, 0, side),
		Right:  clamp(s.Right, 0, side),
		Top:    clamp(s.Top, 0, top),
		Bottom: clamp(s.Bottom, 0, top),
	}
}

func clampColor(c Color) Color {
	return Color{R: clamp(c.R, 0, 1), G: clamp(c.G, 0, 1), B: clamp(c.B, 0, 1), A: clamp(c.A, 0, 1)}
}

// NormalizeRotation snaps an angle to 0, 90, 180 or 270.
func NormalizeRotation(deg float64) float64 {
	if math.IsNaN(deg) || math.IsInf(deg, 0) {
		return 0
	}
	r := math.Mod(math.Round(deg/90)*90, 360)
	if r < 0 {
		r += 360
	}
	return r + 0 // turns -0 into 0
}

// Clamp returns a copy with every value inside Rulka's limits.
// Unknown enum values fall back to the module defaults.
// Missing default sprites and sounds are appended.
func (c Config) Clamp() Config {
	d := Default()
	c = c.Clone()

	c.CellWidth = clamp(c.CellWidth, CellWidthMin, CellWidthMax)
	c.CellHeight = clamp(c.CellHeight, CellHeightMin, CellHeightMax)
	c.CellGap = clamp(c.CellGap, CellGapMin, CellGapMax)
	c.MoveSpeed = clamp(c.MoveSpeed, MoveSpeedMin, MoveSpeedMax)
	c.Acceleration = clamp(c.Acceleration, AccelerationMin, AccelerationMax)
	c.EvenMoveTimer = clamp(c.EvenMoveTimer, EvenMoveTimerMin, EvenMoveTimerMax)
	c.Deceleration = clamp(c.Deceleration, DecelerationMin, DecelerationMax)

	if c.RandomMode < FullRandom || c.RandomMode > CycledRandomList {
		c.RandomMode = d.RandomMode
	}
	if c.CellMode < CellDefault || c.CellMode > CellClosed {
		c.CellMode = d.CellMode
	}
	if p := &c.ImageParameters; p.ImageFill < FillNativeSize || p.ImageFill > FillFull {
		p.ImageFill = d.ImageParameters.ImageFill
	}

	a := &c.ArrowConfig
	a.CellCoverage = clamp(a.CellCoverage, ArrowCoverageMin, ArrowCoverageMax)
	a.Pivot = clamp(a.Pivot, ArrowPivotMin, ArrowPivotMax)
	a.CellAttachPoint = clamp(a.CellAttachPoint, ArrowAttachMin, ArrowAttachMax)

	presence := Constructor().ArrowsPresence
	copy(presence, c.ArrowsPresence)
	c.ArrowsPresence = presence

	c.ImageParameters.Padding = clampSize(c.ImageParameters.Padding, PaddingSideMax, PaddingTopMax)
	c.FieldSize = clampSize(c.FieldSize, FieldSideMax, FieldTopMax)
	c.StartRotation = NormalizeRotation(c.StartRotation)

	for i := range c.CustomSounds {
		c.CustomSounds[i].Volume = clamp(c.CustomSounds[i].Volume, 0, 1)
	}
	for _, s := range d.CustomSounds {
		if _, ok := c.Sound(s.ElementID); !ok {
			c.CustomSounds = append(c.CustomSounds, s)
		}
	}
	for i := range c.CustomSprites {
		s := &c.CustomSprites[i]
		s.InnerColor = clampColor(s.InnerColor)
		s.OuterColor = clampColor(s.OuterColor)
		s.TextParameters.TextColor = clampColor(s.TextParameters.TextColor)
	}
	for _, s := range d.CustomSprites {
		if _, ok := c.Sprite(s.ElementID); !ok {
			c.CustomSprites = append(c.CustomSprites, s)
		}
	}
	return c
}

// EffectiveCellWidth is RouletteConfig.CellWidth: at least 100.
func (c Config) EffectiveCellWidth() float64 {
	return math.Max(c.CellWidth, CellWidthFloor)
}

// EffectiveCellHeight is RouletteConfig.CellHeight: at least 30.
func (c Config) EffectiveCellHeight() float64 {
	return math.Max(c.CellHeight, CellHeightFloor)
}

// CellsCount is RouletteConfig.CellsCount for a cell area of fieldHeight.
// Unity's Mathf.RoundToInt rounds half to even.
func (c Config) CellsCount(fieldHeight float64) int {
	return int(math.RoundToEven(fieldHeight / (c.EffectiveCellHeight() + c.CellGap)))
}

// WithCellsCount is RecalculateCellParameters(n): it rewrites CellHeight
// so that n cells and their gaps fill fieldHeight. n is clamped to 1–99.
func (c Config) WithCellsCount(fieldHeight float64, n int) Config {
	n = max(CellCountMin, min(n, CellCountMax))
	c = c.Clone()
	c.CellHeight = math.RoundToEven((fieldHeight - float64(n-1)*c.CellGap) / float64(n))
	return c
}
