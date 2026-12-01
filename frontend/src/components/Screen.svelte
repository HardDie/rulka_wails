<!--
  The Image Roulette screen: Rulka's work window and the port's plain panel (ADR 017).
  Laid out in reference px, then scaled like Unity's Canvas Scaler (ADR 008).
  The work window is WorkWindow.svelte, shared with the OBS page.
  The panel: a row of text buttons (lib/nav.ts), then the open page from the `panel` snippet.
  `dialog` renders over the panel (the leave dialog, ADR 017 §7.6).
-->
<script lang="ts">
  import type {Snippet} from 'svelte'
  import WorkWindow from './WorkWindow.svelte'
  import {scaleCanvas} from '../lib/scaler'
  import {ariaCurrent, go, PAGES, START_PAGE, type PageId} from '../lib/nav'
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
            data-el={p.el}
            data-i18n={p.label}
            aria-current={ariaCurrent(page, p.id)}
            onclick={() => click(p.id)}
          >{$t(p.label)}</button>
        {/each}
      </nav>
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

  /* Panel: right column, stretched vertically (ADR 017 §2). */
  .panel {
    position: absolute;
    right: var(--panel-right);
    top: var(--panel-top);
    bottom: var(--panel-bottom);
    width: var(--panel-width);
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    border: 1px solid var(--ui-line);
    border-radius: var(--ui-radius);
    background: var(--ui-bg);
    color: var(--ui-text);
    font-family: var(--font-ui);
    font-size: var(--ui-font);
  }

  .nav {
    display: flex;
    flex: none;
    height: var(--nav-height);
    border-bottom: 1px solid var(--ui-line);
    box-sizing: border-box;
  }

  .nav button {
    flex: 1 1 auto;
    padding: 0 4px;
    border: 0;
    border-bottom: 4px solid transparent;
    background: none;
    color: var(--ui-muted);
    font: inherit;
    font-size: var(--ui-font-title);
    white-space: nowrap;
    cursor: pointer;
  }

  .nav button:hover {
    color: var(--ui-text);
  }

  .nav button[aria-current='page'] {
    color: var(--ui-text);
    border-bottom-color: var(--ui-accent);
  }

  .nav button:focus-visible {
    outline: 2px solid var(--ui-accent);
    outline-offset: -2px;
  }

  /* The open page scrolls; Settings and OBS scroll their form above the Save bar. */
  .page {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
  }
</style>
