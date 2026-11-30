# 11. Content list scroll and tab windows

* **Status:** Superseded by [017](017-simple-settings.md)
* **Date:** 2026-11-29
* **Authors:** @HardDie

---

## Context

1. Tab 1 shows the image list (`Viewer`) over the work area.
2. Rulka's list `Content` has its pivot at the centre.
   1. Unity grows and shrinks it around the view's centre.
   2. A short list sits centred; a new long list shows its middle.
   3. `ref-list-tab.png` shows this: ten images, row 2 on top.
3. The scrollbars are sliced sprites with Unity's handle rule.
4. Unity keeps an inactive window's state, scroll included.

## Considered options

1. **Own scroll model in `lib/contentList.ts`**
   1. Won.
   2. A pure `scroll` value: the Content's offset from centred.
   3. Pure functions settle, size the handle and map drags.
   4. Sprite scrollbars, positions matching the capture.
2. **Native `overflow: auto` with a styled scrollbar**
   1. Lost.
   2. Always top-aligned; no centred short list.
   3. Scrollbar sprites and geometry hard to match.
3. **Unmount windows on tab switch**
   1. Lost.
   2. The list would lose its scroll place.

## Decision

Use option 1. Keep both tab windows mounted.

1. `scroll` resets to centred on a load (new entry IDs).
2. A removal keeps `scroll`, then clamps it.
3. Wheel moves by the browser's pixel delta.
4. `App.svelte` hides the inactive window with `hidden`.

## Consequences

### Positive

1. Matches the reference capture within 3 px.
2. Scroll logic is unit-tested without a DOM.

### Negative and risks

1. No inertia or elastic bounce animation.
2. Wheel speed differs from Rulka (sensitivity 1).
3. All rows render; very long lists cost DOM nodes.

### Neutral

1. View and track heights are measured; they stretch with the window.
