<!--
  The Image Roulette screen: Rulka's work window and the port's panel (ADR 017),
  in Rulka's look (ADR 020): bookmark tabs over a blue frame.
  Laid out in reference px, then scaled like Unity's Canvas Scaler (ADR 008).
  The work window is WorkWindow.svelte, shared with the OBS page.
  The panel: a row of icon buttons (lib/nav.ts), then the open page from the `panel` snippet.
  `dialog` renders over the panel (the leave dialog, ADR 017 §7.6).
-->
<script lang="ts">
  import type {Snippet} from 'svelte'
  import WorkWindow from './WorkWindow.svelte'
  import {scaleCanvas} from '../lib/scaler'
  import {ariaCurrent, go, iconSize, PAGES, START_PAGE, type PageId} from '../lib/nav'
  import {t} from '../lib/i18n'
  import type {State} from '../lib/model'
  import type {Frame} from '../lib/animator'

  interface Props {
    page?: PageId
    // Roulette state and animator frame for the work window.
    state?: State | null
    frame?: Frame | null
    // Click on a Closed-mode cell (ToggleCover).
    onCellClick?: (cell: number) => void
    // The open page; only it is mounted.
    panel?: Snippet<[PageId]>
    // A nav click. Without it the click opens the page at once;
    // with it the parent decides (ADR 017 §7.6: the leave dialog).
    onNavigate?: (next: PageId) => void
    // Over the panel: the leave dialog.
    dialog?: Snippet
  }

  let {page = $bindable(START_PAGE), state: st = null, frame = null, onCellClick, panel, onNavigate, dialog}: Props = $props()

  function click(id: PageId) {
    if (onNavigate) onNavigate(go(page, id))
    else page = go(page, id)
  }

  let innerWidth = $state(0)
  let innerHeight = $state(0)
  let canvas = $derived(scaleCanvas(innerWidth, innerHeight))
</script>

<svelte:window bind:innerWidth bind:innerHeight />

<div class="viewport">
  <div
    class="canvas"
    data-el="Canvas"
    style:width="{canvas.width}px"
    style:height="{canvas.height}px"
    style:transform="scale({canvas.scale})"
  >
    <div class="work">
      <WorkWindow state={st} {frame} {onCellClick} />
    </div>

    <section class="panel" data-el="Panel">
      <nav class="nav" data-el="PanelNav">
        {#each PAGES as p (p.id)}
          <button
            type="button"
            class="rk-tab"
            data-el={p.el}
            data-i18n={p.label}
            aria-current={ariaCurrent(page, p.id)}
            aria-label={$t(p.label)}
            title={$t(p.label)}
            onclick={() => click(p.id)}
          ><img
              src={p.icon}
              alt=""
              class:pixel={p.pixel}
              width={iconSize(p)}
              height={iconSize(p)}
              draggable="false"
            /></button>
        {/each}
      </nav>
      <!-- Rulka's blue frame under the tabs; the open tab covers its top line. -->
      <div class="frame rk-window" data-el="PanelFrame" aria-hidden="true"></div>
      {#key page}
        <div class="page" data-el="PanelPage" data-page={page}>{@render panel?.(page)}</div>
      {/key}
      {@render dialog?.()}
    </section>
  </div>
</div>

<style>
  .viewport {
    position: fixed;
    inset: 0;
    overflow: hidden;
    background: var(--color-bg);
    color: var(--color-text);
    font-family: var(--font-ui);
  }

  .canvas {
    position: absolute;
    left: 0;
    top: 0;
    transform-origin: 0 0;
  }

  .canvas :global(img) {
    image-rendering: pixelated;
  }

  /* WorkWindow: centre anchors, pos -247,0. */
  .work {
    position: absolute;
    left: calc(50% + var(--work-shift-x) - var(--work-width) / 2);
    top: calc(50% - var(--work-height) / 2);
    width: var(--work-width);
    height: var(--work-height);
  }

  /* Panel: right column, stretched vertically (ADR 017 §2).
     The 1 px border keeps the boxes of ADR 017; the frame is drawn inside. */
  .panel {
    position: absolute;
    right: var(--panel-right);
    top: var(--panel-top);
    bottom: var(--panel-bottom);
    width: var(--panel-width);
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    border: 1px solid transparent;
    color: var(--ui-text);
    font-family: var(--font-ui);
    font-size: var(--ui-font);
  }

  /* From the tabs' bottom ring to the panel bottom; over the page, not clickable. */
  .frame {
    position: absolute;
    left: 0;
    right: 0;
    top: calc(var(--nav-height) - var(--rk-ring));
    bottom: 0;
    z-index: 2;
    background: none;
    pointer-events: none;
  }

  .nav {
    display: flex;
    flex: none;
    gap: 4px;
    height: var(--nav-height);
    box-sizing: border-box;
  }

  /* Bookmark tabs (P8.3) with icons (P7.4). The open tab sits above the
     frame, its dark centre hiding the frame line: tab and page join. */
  .nav button {
    position: relative;
    z-index: 1;
    flex: 1 1 0;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    cursor: pointer;
  }

  .nav button[aria-current='page'] {
    z-index: 3;
  }

  .nav img {
    flex: none;
    opacity: 0.7;
    pointer-events: none;
  }

  /* Rulka's pixel art stays sharp; the OBS logo is a vector. */
  .nav img.pixel {
    image-rendering: pixelated;
  }

  .nav img:not(.pixel) {
    image-rendering: auto;
  }

  .nav button:hover img,
  .nav button[aria-current='page'] img {
    opacity: 1;
  }

  .nav button:focus-visible {
    outline: 2px solid var(--ui-accent);
    outline-offset: -4px;
  }

  /* The open page scrolls; Settings and OBS scroll their form above the Save bar. */
  .page {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
  }
</style>
