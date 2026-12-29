# 25. OBS source size: the page fills the source

* **Status:** Accepted
* **Date:** 2026-12-29
* **Authors:** @HardDie

---

## Context

1. The streamer wants 16:9 in some scenes and 4:3 in others.
2. OBS owns the source size: Width and Height of the Browser Source.
   1. The URL cannot change it.
3. ADR 015 §16 fitted a fixed 1386 × 1040 window into the source.
   1. A 16:9 source got empty bars left and right.
4. Sideways (90°, 270°) the strip runs along the width.
   1. Go sent cells for the 1386 px window only.
   2. A wider window would show gaps at both ends.
5. Rulka draws no cell before the first one of a fresh strip.

## Considered options

1. **The page widens its window to the source's aspect**
   1. Won.
   2. One URL serves every scene.
   3. Nothing to save or keep in sync.
2. **Query variable `?aspect=16:9`**
   1. Lost. The source size must be set in OBS anyway.
   2. The two could contradict each other.
3. **A saved setting that Go applies**
   1. Lost. Two sources could not differ.
4. **Side cells made up by the page**
   1. Lost. A made-up cell would change its image when it enters.
5. **Widen the strip in Go (a longer field)**
   1. Lost. The centre cell and the cell height would change.
   2. The app window would no longer match.
6. **Wider cells in a vertical 16:9 window**
   1. Lost. Tall covers get only more empty space.

## Decision

Use option 1, with side cells from Go.

1. Page width (`pageWidth` in `lib/overlay.ts`).
   1. `1040 · W / H` reference px, W × H the source.
   2. Never below 1386: a narrower source gets bars.
   3. Never above 2586 (`SIDE_MARGIN` 600 a side).
   4. A valid `?scale=` keeps the 1386 window, as before.
2. Only the frame, background and cell area widen (`widen`).
   1. Cells, arrows and motion keep size and centre.
3. Side cells in Go (`SideMargin`, `internal/roulette/strip.go`).
   1. Sideways only; a vertical strip is unchanged.
   2. After the strip: spawned early, in the normal event order.
   3. So a cell has its final image before it enters.
   4. Before a fresh strip: random entries, negative indexes.
   5. Those use their own RNG; the filler does not notice.
   6. The app window masks all of them.
4. Content changes.
   1. Load, Remove, Clear, Shuffle: side cells refill too.
   2. Delete winner: side cells keep their images.
   3. Only those ahead that show the deleted image change.
5. Card "Size" on the OBS page.
   1. 16:9 (1920 × 1080), 4:3 (1440 × 1080) or Custom.
   2. It shows the numbers to type into OBS.
   3. It shapes the preview; a tall one is capped at 600 px.
   4. It is not saved and not part of the form.
   5. Custom sides: 1–8192.
   6. The OBS page of the panel now scrolls to the preview.
6. The app window keeps 1386 × 1040.

## Consequences

### Positive

1. 16:9 and 4:3 sources can use the same URL at once.
2. Sideways at 16:9 shows more images.
3. An existing 1386 × 1040 source looks the same.

### Negative and risks

1. An existing 16:9 source loses its bars after the update.
2. In "no repeats on screen" mode a side cell may repeat an image.
   1. The mode counts the app window's cells only.
3. Sources wider than about 2.49:1 still get bars.
4. The size choice resets when the OBS page is left.

### Neutral

1. A sideways state carries a few more cells.
