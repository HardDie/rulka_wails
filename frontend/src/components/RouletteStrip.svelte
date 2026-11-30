<!--
  The roulette strip: cells, images, covers and arrows of the work window.
  It fills the WorkWindow box; the frame (View) is drawn by the parent.
  Data comes from props only (no Wails, no timers), so the OBS page can mount it.
  `onCellClick` is optional: the app window passes ToggleCover, the OBS page
  omits it and its cells take no clicks.
  Geometry lives in lib/strip.ts; motion comes from lib/animator.ts.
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
    fieldRect,
    placeImage,
    rotation,
    cellsInRange,
    visibleRange,
    stripColors,
    viewSize,
    workSize,
    CELL_INSET,
    CellMode,
  } from '../lib/strip'
  import {isWhite, tintMatrix} from '../lib/tint'
  import {useTinted} from '../lib/tinted.svelte'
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
  const id = $props.id()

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
  let colors = $derived(stripColors(cfg))
  let arrowList = $derived(arrows(cfg, field))
  let smooth = $derived(cfg.imageParameters.filtation)
  // Rulka's CellCover sits on ImageContent: only Closed cells take clicks.
  let clickable = $derived(!!onCellClick && cfg.cellMode === CellMode.Closed)
  const SRC = {left: arrowLeft, right: arrowRight}
  const EL = {left: 'ArrowLeft', right: 'ArrowRight'}
  let tint = $derived({left: colors.arrowLeft, right: colors.arrowRight})
  // Tints baked into the arrow sprites; the filter only until they are ready.
  const bakeLeft = useTinted(() => ({src: SRC.left, tint: tint.left}))
  const bakeRight = useTinted(() => ({src: SRC.right, tint: tint.right}))
  let arrowSrc = $derived({left: bakeLeft.url ?? SRC.left, right: bakeRight.url ?? SRC.right})
  let arrowFilter = $derived({
    left: !isWhite(tint.left) && !bakeLeft.url,
    right: !isWhite(tint.right) && !bakeRight.url,
  })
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
    style:left="{field.x}px"
    style:top="{field.y}px"
    style:width="{field.w}px"
    style:height="{field.h}px"
  >
    <div class="track" style:transform="translate3d(0, {-offset}px, 0)">
    {#each cells as c (c.index)}
      {@const look = c.odd ? colors.cellOdd : colors.cellEven}
      {@const place = c.entry ? placeImage(box, {w: c.entry.width, h: c.entry.height}, cfg.imageParameters.imageFill) : null}
      <div
        class="cell"
        data-el="ImageCell"
        data-cell={c.index}
        data-item={c.entry?.id ?? 0}
        data-odd={c.odd}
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
          <div class="inset" data-el="CellBackground" style:background={look.inner}
            style:inset="{CELL_INSET.y}px {CELL_INSET.x}px"></div>
          <Sliced sprite={COMMON_BORDER} tint={look.outer} el="CellBorder" />
          {#if c.entry && place}
            <img
              class="image"
              data-el="ImageContent"
              src={imageUrl(c.entry.id)}
              alt={c.entry.name}
              draggable="false"
              decoding="async"
              style:left="{place.rect.x}px"
              style:top="{place.rect.y}px"
              style:width="{place.rect.w}px"
              style:height="{place.rect.h}px"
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
              <div class="inset" data-el="CellCover" style:background={colors.cellOdd.inner}
                style:inset="{CELL_INSET.y}px {CELL_INSET.x}px"></div>
              <Sliced sprite={COMMON_BORDER} tint={colors.cellOdd.outer} el="CellCoverBorder" />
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
      src={arrowSrc[a.side]}
      alt=""
      draggable="false"
      style:left="{a.rect.x}px"
      style:top="{a.rect.y}px"
      style:width="{a.rect.w}px"
      style:height="{a.rect.h}px"
      style:transform-origin="{a.pivot}px 50%"
      style:transform={arrowTransform(a, swing)}
      style:filter={arrowFilter[a.side] ? `url(#arrow-${a.side}-${id})` : null}
    />
    {#if arrowFilter[a.side]}
      <svg class="defs" aria-hidden="true">
        <filter id="arrow-{a.side}-{id}" color-interpolation-filters="sRGB">
          <feColorMatrix type="matrix" values={tintMatrix(tint[a.side])} />
        </filter>
      </svg>
    {/if}
  {/each}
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

  .defs {
    position: absolute;
    width: 0;
    height: 0;
  }
</style>
