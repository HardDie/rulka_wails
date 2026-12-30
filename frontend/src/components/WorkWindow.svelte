<!--
  The work window: background (RouletterBackground), tinted frame (View/Border)
  and the roulette strip. 1386 x 1040 reference px; the parent places it.
  The OBS page passes a larger `width` with a widened state (ADR 025).
  Props only, no Wails: the app window (Screen) and the OBS page mount it (ADR 015 §14).
  `onCellClick` is optional; without it the cells take no clicks.
-->
<script lang="ts">
  import Sliced from './Sliced.svelte'
  import RouletteStrip from './RouletteStrip.svelte'
  import type {State} from '../lib/model'
  import type {Frame} from '../lib/animator'
  import {COMMON_BORDER} from '../lib/sprites'
  import {DEFAULT_THEME, isSwitch, SWITCH} from '../lib/theme'

  interface Props {
    // Roulette state; null: frame and background only.
    state?: State | null
    // Animator frame; null: the strip at rest at state.strip.offset.
    frame?: Frame | null
    // Click on a Closed-mode cell, by cell index.
    onCellClick?: (cell: number) => void
    // Width in reference px; default: Rulka's --work-width.
    width?: number
  }

  let {state: st = null, frame = null, onCellClick, width}: Props = $props()

  // SPRITE_BACKGROUND_IMG colors: fixed (ADR 017 §12).
  const background = DEFAULT_THEME.background
  // Switch style (ADR 026): one rounded line, half blue, half red.
  let flat = $derived(isSwitch(st?.config))
  const flatFrame = `linear-gradient(${SWITCH.background}, ${SWITCH.background}) padding-box, ` +
    `linear-gradient(90deg, ${SWITCH.left} 50%, ${SWITCH.right} 50%) border-box`
</script>

<div class="work" data-el="WorkWindow" style:width={width ? `${width}px` : null}>
  <div class="fill" data-el="View">
    {#if flat}
      <div class="flat-frame" data-el="SwitchFrame" style:background={flatFrame}
        style:inset="{SWITCH.margin}px" style:border-width="{SWITCH.line}px"></div>
    {:else}
      <div class="work-inner" data-el="RouletterBackground" style:background={background.inner}></div>
      <Sliced sprite={COMMON_BORDER} tint={background.outer} el="Border" />
    {/if}
  </div>
  {#if st}
    <!-- RouletteStrip draws CellsContainer and the arrows over the frame. -->
    <RouletteStrip
      state={st}
      offset={frame?.offset ?? st.strip.offset}
      swing={frame?.swing ?? 0}
      covers={frame?.covers}
      {onCellClick}
    />
  {/if}
</div>

<style>
  .work {
    position: relative;
    width: var(--work-width);
    height: var(--work-height);
  }

  .work :global(img) {
    image-rendering: pixelated;
  }

  .fill {
    position: absolute;
    inset: 0;
  }

  .flat-frame {
    position: absolute;
    box-sizing: border-box;
    border: solid transparent;
    border-radius: 34px;
  }

  .work-inner {
    position: absolute;
    inset: var(--work-inner-inset);
  }
</style>
