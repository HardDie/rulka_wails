<!--
  The Image Roulette screen frame: work window, save button, control panel and tabs.
  Laid out in reference px (Layout-Spec.md), then scaled like Unity's Canvas Scaler.
  `cells` renders inside WorkWindow (RouletteStrip); `window` inside Windows.
-->
<script lang="ts">
  import type {Snippet} from 'svelte'
  import Sliced from './Sliced.svelte'
  import {scaleCanvas} from '../lib/scaler'
  import {COMMON_BORDER, BOOKMARK} from '../lib/sprites'
  import {clickTab, START_TAB, TABS, type Tab} from '../lib/tabs'
  import {DEFAULT_THEME, PANEL_BORDER, SAVE_FILL, saveBorder, type BorderColors} from '../lib/theme'
  import saveSettingsIcon from '../assets/icons/saveSettingsIcon.png'

  interface Props {
    tab?: number
    cells?: Snippet
    window?: Snippet<[Tab]>
    // Work window colors (SPRITE_BACKGROUND_IMG); default theme if missing.
    background?: BorderColors
    // Config changed since the last save: the Save button frame turns red.
    unsaved?: boolean
    onSave?: () => void
  }

  let {
    tab = $bindable(START_TAB), cells, window: win, background = DEFAULT_THEME.background, unsaved = false, onSave,
  }: Props = $props()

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
    <div class="work" data-el="WorkWindow">
      <div class="fill" data-el="View">
        <div class="work-inner" data-el="RouletterBackground" style:background={background.inner}></div>
        <Sliced sprite={COMMON_BORDER} tint={background.outer} el="Border" />
      </div>
      <!-- RouletteStrip (P3.2) draws CellsContainer and the arrows here. -->
      {@render cells?.()}
    </div>

    <!-- SaveSettings; HighlightedButton: red frame while unsaved. -->
    <button class="save" type="button" data-el="SaveButton" data-tooltip="TOOLTIP_SAVE_SETTINGS"
      data-unsaved={unsaved ? '' : null} style:background={SAVE_FILL} onclick={() => onSave?.()}>
      <Sliced sprite={COMMON_BORDER} tint={saveBorder(unsaved)} inset="calc(-1 * var(--save-border-out))" el="SaveBorder" />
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
