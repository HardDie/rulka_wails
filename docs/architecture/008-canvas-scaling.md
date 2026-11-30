# 8. Unity canvas in CSS: reference px and one scale

* **Status:** Accepted
* **Date:** 2026-11-29
* **Authors:** @HardDie

---

## Context

1. Rulka lays out the module on a 1920×1080 canvas.
   1. Canvas Scaler: Scale With Screen Size.
   2. Match Width Or Height, match = 0.
2. The window can have any size and aspect.
3. `Layout-Spec.md` gives every box in reference px.
4. Sprites are pixel art with 9-slice borders.
   1. Unity tints them with `Image.color` (multiply).
   2. Tints are theme values, changed at runtime.
5. The OBS page (P4) must reuse the same components.

## Considered options

1. **Lay out in reference px, scale the root with `transform: scale`**
   1. Won.
   2. CSS values are the spec values; no math per element.
   3. Borders, fonts and icons scale together, like Unity.
2. **Convert each box to `vw` / `%`**
   1. Lost.
   2. Every value needs a conversion; 9-slice borders do not scale.
3. **CSS `zoom`**
   1. Lost.
   2. Rounds sizes per element; boxes drift by a pixel.
4. **Tint: pre-tinted PNG per color**
   1. Lost: tints change at runtime.
5. **Tint: CSS mask with a flat color**
   1. Lost: loses the sprite's black outline.

## Decision

Use option 1.

1. `lib/scaler.ts` is Unity's rule, pure and tested.
   1. `scale = 2^lerp(log2(W/1920), log2(H/1080), match)`.
   2. Canvas size = window size / scale.
   3. With match 0 the canvas is 1920 wide; its height follows the aspect.
2. `Screen.svelte` renders a canvas div of that size.
   1. `transform: scale(s)`, origin top-left.
   2. Children use CSS that mirrors their anchors.
   3. Stretched anchors stay stretched; centred ones stay centred.
3. 9-slice sprites use `border-image` with the slice in px.
   1. One sprite px is one reference px.
4. Tints are baked once per sprite and color into a canvas image.
   1. A plain 8-bit multiply, as `feColorMatrix` in sRGB does.
   2. White tint draws the sprite as is.
   3. An SVG `feColorMatrix` filter draws until the bake is ready.
   4. Filters alone re-ran on each repaint in WebKit and stalled the spin.
5. The right panel is plain CSS in reference px ([ADR 017](017-simple-settings.md)).
   1. It scales with the canvas like the rest.
   2. No sprites or tints in it; the work window is unchanged.
   3. From P6.7 tint colors are constant: the color editors are gone.

## Consequences

### Positive

1. Playwright checks boxes against the spec at 1920×1080 directly.
2. Any window size keeps Rulka's proportions.
3. The OBS page can mount the same canvas at its own size.

### Negative and risks

1. Sub-pixel scales blur pixel-art edges a little.
2. Unity's pixel-perfect snapping is not reproduced.
3. A filter per tinted element; cells (P3.2) multiply them.

### Neutral

1. Pointer coordinates inside the canvas are in screen px.
