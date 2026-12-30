<!--
  The roulette strip: cells, images, covers and arrows of the work window.
  It fills the WorkWindow box; the frame (View) is drawn by the parent.
  Data comes from props only (no Wails, no timers), so the OBS page can mount it.
  `onCellClick` is optional: the app window passes ToggleCover, the OBS page
  omits it and its cells take no clicks.
  Geometry lives in lib/strip.ts; motion comes from lib/animator.ts.
  The Switch style (ADR 026) draws bare rounded images and an outline
  on the winner place; both grow at rest, instead of cell borders and arrows.
  Cells carry their file name as `data-tooltip-text` (ImageCell's Tooltip).
-->
<script lang="ts">
  import Sliced from './Sliced.svelte'
  import {imageUrl, type State} from '../lib/model'
  import {COMMON_BORDER} from '../lib/sprites'
  import {
    arrows,
    arrowTransform,
    cellSize,
    coverShift,
    contentBox,
    drawnRect,
    fieldRect,
    frameCut,
    placeImage,
    pointerRect,
    rotation,
    sideways,
    cellsInRange,
    visibleRange,
    viewSize,
    workSize,
    CELL_INSET,
    CellMode,
  } from '../lib/strip'
  import {DEFAULT_THEME, isSwitch, SWITCH} from '../lib/theme'
  import arrowLeft from '../assets/sprites/arrowLeft.png'
  import arrowRight from '../assets/sprites/arrowNew.png'

  interface Props {
    state: State
    // Strip offset in reference px (up positive); the animator drives it.
    offset: number
    // Arrow swing 0..1 (animator); 0 is at rest.
    swing?: number
    // Closed-mode cover slides by cell index (animator); missing: at rest.
    covers?: Map<number, number>
    // Click on a Closed-mode cell (CellCover.OnPointerClick), by cell index.
    onCellClick?: (cell: number) => void
  }

  let {state: st, offset, swing = 0, covers, onCellClick}: Props = $props()

  let cfg = $derived(st.config)
  let rot = $derived(rotation(cfg.startRotation))
  let work = $derived(workSize(st.field, cfg.fieldSize))
  let field = $derived(fieldRect(st.field, cfg.fieldSize))
  let view = $derived(viewSize(cellSize(cfg), rot))
  let box = $derived(contentBox(view, cfg.imageParameters.padding))
  // Cells sit at offset 0 inside one track that the offset moves by
  // transform: a frame only shifts a composited layer. The cell set is
  // rebuilt only when a cell enters or leaves the field.
  let range = $derived(visibleRange(st, offset))
  let first = $derived(range[0])
  let last = $derived(range[1])
  let cells = $derived(cellsInRange(st, first, last, 0, covers))
  const NO_CUT = {left: 0, right: 0, top: 0, bottom: 0}
  const FRAME_EDGE = {w: SWITCH.margin + SWITCH.rail + SWITCH.line, h: SWITCH.margin + SWITCH.line}
  let flat = $derived(isSwitch(cfg))
  let arrowList = $derived(flat ? [] : arrows(cfg, field))
  // Upright, the Switch frame masks the cells at its edge; sideways the
  // home screen does (WorkWindow).
  let cut = $derived(sideways(cfg.startRotation) ? NO_CUT : frameCut(cfg.fieldSize, FRAME_EDGE))
  let pointer = $derived(flat ? pointerRect(cfg, field, cut, SWITCH.pop) : null)
  // Switch style: at rest the cell under the outline stands out. Only CSS
  // transitions move it, so a spin costs no extra work per frame.
  let resting = $derived(flat && !st.spin)
  const popped = (y: number) => resting && Math.abs(y + offset) < 2
  let smooth = $derived(cfg.imageParameters.filtation)
  // Rulka's CellCover sits on ImageContent: only Closed cells take clicks.
  let clickable = $derived(!!onCellClick && cfg.cellMode === CellMode.Closed)
  const SRC = {left: arrowLeft, right: arrowRight}
  const EL = {left: 'ArrowLeft', right: 'ArrowRight'}
  // Fixed colors (ADR 017 §12): cells, and the cover (SPRITE_CELL_ODD_IMG).
  const cellLook = DEFAULT_THEME.cellEven
  const coverLook = DEFAULT_THEME.cellOdd
</script>

<div
  class="local"
  data-el="RouletteStrip"
  style:width="{work.w}px"
  style:height="{work.h}px"
  style:margin-left="{-work.w / 2}px"
  style:margin-top="{-work.h / 2}px"
  style:transform={rot ? `rotate(${-rot}deg)` : null}
>
  <div
    class="field"
    data-el="CellsContainer"
    style:clip-path={flat ? `inset(${cut.top}px ${cut.right}px ${cut.bottom}px ${cut.left}px round 10px)` : null}
    style:left="{field.x}px"
    style:top="{field.y}px"
    style:width="{field.w}px"
    style:height="{field.h}px"
  >
    <div class="track" style:transform="translate3d(0, {-offset}px, 0)">
    {#each cells as c (c.index)}
      {@const place = c.entry ? placeImage(box, {w: c.entry.width, h: c.entry.height}, cfg.imageParameters.imageFill) : null}
      <div
        class="cell"
        data-el="ImageCell"
        data-cell={c.index}
        class:flat
        style:transform={popped(c.y) ? `scale(${SWITCH.pop})` : null}
        data-item={c.entry?.id ?? 0}
        data-tooltip-text={c.entry?.name}
        style:left="{c.rect.x}px"
        style:top="{c.rect.y}px"
        style:width="{c.rect.w}px"
        style:height="{c.rect.h}px"
      >
        <!-- View counter-rotates, so the cell and its image stay upright. -->
        <div
          class="view"
          style:width="{view.w}px"
          style:height="{view.h}px"
          style:margin-left="{-view.w / 2}px"
          style:margin-top="{-view.h / 2}px"
          style:transform={rot ? `rotate(${rot}deg)` : null}
        >
          {#if !flat}
            <div class="inset" data-el="CellBackground" style:background={cellLook.inner}
              style:inset="{CELL_INSET.y}px {CELL_INSET.x}px"></div>
            <Sliced sprite={COMMON_BORDER} tint={cellLook.outer} el="CellBorder" />
          {/if}
          {#if c.entry && place}
            {@const pic = flat ? drawnRect(place, {w: c.entry.width, h: c.entry.height}) : place.rect}
            <img
              class="image"
              class:flat
              data-el="ImageContent"
              src={imageUrl(c.entry.id)}
              alt={c.entry.name}
              draggable="false"
              decoding="async"
              style:left="{pic.x}px"
              style:top="{pic.y}px"
              style:width="{pic.w}px"
              style:height="{pic.h}px"
              style:object-fit={place.fit}
              style:image-rendering={smooth ? 'auto' : 'pixelated'}
            />
          {/if}
          {#if clickable}
            <!-- Hit box of ImageContent (raycast target even when empty). -->
            {@const hit = place?.rect ?? box}
            <button
              class="hit"
              type="button"
              data-el="CellHit"
              aria-label={c.entry?.name ?? ''}
              style:left="{hit.x}px"
              style:top="{hit.y}px"
              style:width="{hit.w}px"
              style:height="{hit.h}px"
              onclick={() => onCellClick?.(c.index)}
            ></button>
          {/if}
        </div>
        {#if c.covered}
          {@const shift = coverShift(view, rot, c.cover)}
          <div class="cover-mask" data-el="CoverMask">
            <div class="cover" data-cover={c.cover}
              style:transform={c.cover ? `translate(${shift.x}px, ${shift.y}px)` : null}>
              {#if flat}
                <div class="inset flat" data-el="CellCover" style:background={SWITCH.cover} style:inset="0"></div>
              {:else}
                <div class="inset" data-el="CellCover" style:background={coverLook.inner}
                  style:inset="{CELL_INSET.y}px {CELL_INSET.x}px"></div>
                <Sliced sprite={COMMON_BORDER} tint={coverLook.outer} el="CellCoverBorder" />
              {/if}
            </div>
          </div>
        {/if}
      </div>
    {/each}
    </div>
  </div>

  {#each arrowList as a (a.side)}
    <img
      class="arrow"
      data-el={EL[a.side]}
      src={SRC[a.side]}
      alt=""
      draggable="false"
      style:left="{a.rect.x}px"
      style:top="{a.rect.y}px"
      style:width="{a.rect.w}px"
      style:height="{a.rect.h}px"
      style:transform-origin="{a.pivot}px 50%"
      style:transform={arrowTransform(a, swing)}
    />
  {/each}

  {#if pointer}
    <!-- Two boxes: the outer eases in and out of rest, the inner ticks. -->
    <div
      class="pointer"
      data-el="Pointer"
      style:left="{pointer.x}px"
      style:top="{pointer.y}px"
      style:width="{pointer.w}px"
      style:height="{pointer.h}px"
      style:transform={resting ? `scale(${SWITCH.pop})` : null}
    >
      <div
        class="outline"
        data-el="PointerOutline"
        style:border-color={SWITCH.pointer}
        style:box-shadow={SWITCH.glow}
        style:transform={swing ? `scale(${1 + SWITCH.pulse * swing})` : null}
      >
        <div class="breath" style:border-color={SWITCH.breath}></div>
      </div>
    </div>
  {/if}
</div>

<style>
  /* The work window's own box, rotated by startRotation around its centre. */
  .local {
    position: absolute;
    left: 50%;
    top: 50%;
  }

  /* CellsContainer: inset by fieldSize, masked. */
  .field {
    position: absolute;
    overflow: hidden;
  }

  /* Moves all cells at once; its own GPU layer. */
  .track {
    position: absolute;
    inset: 0;
    will-change: transform;
  }

  .cell {
    position: absolute;
  }

  .view {
    position: absolute;
    left: 50%;
    top: 50%;
  }

  .inset {
    position: absolute;
  }

  .image,
  .arrow {
    position: absolute;
    display: block;
    user-select: none;
  }

  .arrow {
    object-fit: contain;
    image-rendering: pixelated;
    pointer-events: none;
  }

  /* Switch style: round corners. */
  .image.flat,
  .inset.flat {
    border-radius: 8px;
  }

  .cell.flat,
  .pointer {
    transition: transform 0.22s ease-out;
  }

  .pointer {
    position: absolute;
    pointer-events: none;
  }

  .outline {
    position: absolute;
    inset: 0;
    box-sizing: border-box;
    border: 8px solid;
    border-radius: 18px;
  }

  /* A second line over the first; only its opacity moves (compositor). */
  .breath {
    position: absolute;
    inset: -8px;
    border: 8px solid;
    border-radius: 18px;
    animation: breath 2.4s ease-in-out infinite alternate;
  }

  @keyframes breath {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }

  .cover-mask,
  .cover {
    position: absolute;
    inset: 0;
  }

  .cover-mask {
    overflow: hidden;
    /* The cover is no raycast target; clicks reach the hit box below. */
    pointer-events: none;
  }

  .hit {
    position: absolute;
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
  }
</style>
