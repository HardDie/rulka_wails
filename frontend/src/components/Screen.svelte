<!--
  The Image Roulette screen frame: work window, save button, control panel and tabs.
  Laid out in reference px (Layout-Spec.md), then scaled like Unity's Canvas Scaler.
  Later sub-steps fill the `cells` and `window` snippets.
-->
<script lang="ts">
  import type {Snippet} from 'svelte'
  import Sliced from './Sliced.svelte'
  import {scaleCanvas} from '../lib/scaler'
  import {COMMON_BORDER, BOOKMARK} from '../lib/sprites'
  import {clickTab, START_TAB, TABS, type Tab} from '../lib/tabs'
  import {DEFAULT_THEME, PANEL_BORDER, SAVE_BORDER, SAVE_FILL} from '../lib/theme'
  import saveSettingsIcon from '../assets/icons/saveSettingsIcon.png'

  interface Props {
    tab?: number
    cells?: Snippet
    window?: Snippet<[Tab]>
  }

  let {tab = $bindable(START_TAB), cells, window: win}: Props = $props()

  let innerWidth = $state(0)
  let innerHeight = $state(0)
  let canvas = $derived(scaleCanvas(innerWidth, innerHeight))
  const theme = DEFAULT_THEME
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
    <div class="work" data-el="WorkWindow">
      <div class="fill" data-el="View">
        <div class="work-inner" data-el="RouletterBackground" style:background={theme.background.inner}></div>
        <Sliced sprite={COMMON_BORDER} tint={theme.background.outer} el="Border" />
      </div>
      <div class="cells" data-el="CellsContainer">{@render cells?.()}</div>
    </div>

    <!-- P3.5 wires SaveSettings and the highlight. -->
    <button class="save" type="button" data-el="SaveButton" data-tooltip="TOOLTIP_SAVE_SETTINGS"
      style:background={SAVE_FILL}>
      <Sliced sprite={COMMON_BORDER} tint={SAVE_BORDER} inset="calc(-1 * var(--save-border-out))" el="SaveBorder" />
      <img class="fill" src={saveSettingsIcon} alt="" />
    </button>

    <div class="panel" data-el="ControlPanel">
      <Sliced sprite={COMMON_BORDER} tint={PANEL_BORDER} el="PanelBorder" />
      <div class="windows" data-el="Windows">{@render win?.(TABS[tab])}</div>
      <div class="tabs" data-el="TabController">
        <div class="tab-mask" data-el="TabMask">
          {#each TABS as t, i (t.name)}
            <button
              class="tab"
              class:open={i === tab}
              type="button"
              data-el={t.name}
              data-tooltip={t.tooltip}
              aria-pressed={i === tab}
              style:left="calc({i} * var(--tab-step))"
              onclick={() => (tab = clickTab(tab, i))}
            >
              <Sliced sprite={BOOKMARK} />
              {#if t.icon}
                <img class="tab-icon" data-el="{t.name}/TabIcon" src={t.icon} alt="" />
              {/if}
            </button>
          {/each}
        </div>
      </div>
    </div>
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

  button {
    padding: 0;
    border: 0;
    background: none;
    font: inherit;
    color: inherit;
  }

  .fill {
    position: absolute;
    inset: 0;
  }

  /* WorkWindow: centre anchors, pos -247,0. */
  .work {
    position: absolute;
    left: calc(50% + var(--work-shift-x) - var(--work-width) / 2);
    top: calc(50% - var(--work-height) / 2);
    width: var(--work-width);
    height: var(--work-height);
  }

  .work-inner {
    position: absolute;
    inset: var(--work-inner-inset);
  }

  /* CellsContainer: inset by the field size, masked. */
  .cells {
    position: absolute;
    left: var(--field-left);
    right: var(--field-right);
    top: var(--field-top);
    bottom: var(--field-bottom);
    overflow: hidden;
  }

  /* SaveButton: top-right anchor and pivot, pos -12,-12. */
  .save {
    position: absolute;
    right: var(--save-margin);
    top: var(--save-margin);
    width: var(--save-size);
    height: var(--save-size);
  }

  .save img {
    width: 100%;
    height: 100%;
  }

  /* ControlPanel: right anchors, stretched vertically. */
  .panel {
    position: absolute;
    right: var(--panel-right);
    top: var(--panel-top);
    bottom: var(--panel-bottom);
    width: var(--panel-width);
  }

  .windows {
    position: absolute;
    left: var(--windows-left);
    right: var(--windows-right);
    top: var(--windows-y);
    bottom: var(--windows-y);
  }

  /* TabController stands on the panel's top edge, 10 px into it. */
  .tabs {
    position: absolute;
    left: var(--tabs-side);
    right: var(--tabs-side);
    top: calc(-1 * var(--tabs-rise));
    height: var(--tabs-height);
  }

  .tab-mask {
    position: absolute;
    left: 1px;
    right: 0;
    top: 0;
    bottom: var(--tab-clip);
  }

  .tab {
    position: absolute;
    top: 0;
    width: var(--tab-width);
    height: var(--tab-height);
    cursor: pointer;
    /* Closed tabs are clipped by TabMask. */
    clip-path: inset(0 0 var(--tab-clip) 0);
  }

  /* The open tab leaves the mask and covers the panel's top edge. */
  .tab.open {
    clip-path: none;
    z-index: 1;
  }

  .tab-icon {
    position: absolute;
    left: calc((var(--tab-width) - var(--tab-icon)) / 2);
    top: calc((var(--tab-height) - var(--tab-icon)) / 2);
    width: var(--tab-icon);
    height: var(--tab-icon);
  }
</style>
