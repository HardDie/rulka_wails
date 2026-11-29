// Package fit places an image inside a roulette cell.
//
// It follows Rulka's ImageCell.SetContentSize and ResizeImage.
// See docs/wiki/Mechanics.md §6 and §8.
//
// Coordinates are CSS-like: px, origin at the top-left of the cell's
// upright view, y down. The view counter-rotates, so images stay upright
// and only the view size depends on the rotation.
package fit

import (
	"math"

	"rulka_wails/internal/config"
	"rulka_wails/internal/content"
)

// Size is a width and height in px.
type Size struct {
	W float64 `json:"w"`
	H float64 `json:"h"`
}

// Rect is a box in the view: top-left corner and size.
type Rect struct {
	X float64 `json:"x"`
	Y float64 `json:"y"`
	W float64 `json:"w"`
	H float64 `json:"h"`
}

// Sideways reports whether a rotation in degrees turns the view by a
// quarter: Rulka's `z % 180 != 0` (90°, 270°).
func Sideways(rotation float64) bool {
	return math.Mod(rotation, 180) != 0
}

// View is the upright view size of a cell (RouletteCell.AdjustSize).
// Width and height swap at 90° and 270°.
func View(cell Size, rotation float64) Size {
	if Sideways(rotation) {
		return Size{W: cell.H, H: cell.W}
	}
	return cell
}

// Box is the content box: the view minus padding (SetContentSize).
// Its centre moves by ((left − right)/2, (top − bottom)/2).
// Deviation: a negative size is clamped to 0; Rulka draws it mirrored.
func Box(view Size, pad config.ContentSize) Rect {
	w := math.Max(view.W-pad.Left-pad.Right, 0)
	h := math.Max(view.H-pad.Top-pad.Bottom, 0)
	cx := view.W/2 + (pad.Left-pad.Right)/2
	cy := view.H/2 + (pad.Top-pad.Bottom)/2
	return Rect{X: cx - w/2, Y: cy - h/2, W: w, H: h}
}

// Place puts an image of img px into box (ResizeImage).
//
//   - NativeSize: native size if it fits both ways, else as PreserveAspect.
//   - PreserveAspect: the largest box of the image's aspect that fits.
//   - Full: the whole box.
//
// The result is centred in box. An empty image gives a zero rect there.
func Place(box Rect, img Size, mode config.ImageFill) Rect {
	cx, cy := box.X+box.W/2, box.Y+box.H/2
	at := func(w, h float64) Rect { return Rect{X: cx - w/2, Y: cy - h/2, W: w, H: h} }
	if img.W <= 0 || img.H <= 0 {
		return at(0, 0)
	}
	switch {
	case mode == config.FillFull:
		return box
	case mode == config.FillNativeSize && img.W <= box.W && img.H <= box.H:
		return at(img.W, img.H)
	}
	// Unity's Image.PreserveSpriteAspectRatio.
	ratio := img.W / img.H
	if box.H > 0 && ratio > box.W/box.H {
		return at(box.W, box.W/ratio)
	}
	return at(box.H*ratio, box.H)
}

// Cell is View, Box and Place in one call.
func Cell(cell Size, rotation float64, img Size, p config.ImageParameters) Rect {
	return Place(Box(View(cell, rotation), p.Padding), img, p.ImageFill)
}

// CellSize is the cell size Roulette gives each cell: CellWidth × CellHeight.
func CellSize(c config.Config) Size {
	return Size{W: c.EffectiveCellWidth(), H: c.EffectiveCellHeight()}
}

// ItemSize is the size of a loaded image, after the 1600 px cap.
func ItemSize(it content.Item) Size {
	return Size{W: float64(it.Width), H: float64(it.Height)}
}

// ForItem places item in a cell of c, at c's rotation and image settings.
func ForItem(c config.Config, it content.Item) Rect {
	return Cell(CellSize(c), c.StartRotation, ItemSize(it), c.ImageParameters)
}
