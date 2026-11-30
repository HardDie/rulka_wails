<!--
  The work window: background (RouletterBackground), tinted frame (View/Border)
  and the roulette strip. 1386 x 1040 reference px; the parent places it.
  Props only, no Wails: the app window (Screen) and the OBS page mount it (ADR 015 §14).
  `onCellClick` is optional; without it the cells take no clicks.
-->
<script lang="ts">
  import Sliced from './Sliced.svelte'
  import RouletteStrip from './RouletteStrip.svelte'
  import type {State} from '../lib/model'
  import type {Frame} from '../lib/animator'
  import {COMMON_BORDER} from '../lib/sprites'
  import {spriteColors} from '../lib/strip'
  import {DEFAULT_THEME} from '../lib/theme'

  interface Props {
    // Roulette state; null: frame and background only.
    state?: State | null
    // Animator frame; null: the strip at rest at state.strip.offset.
    frame?: Frame | null
    // Click on a Closed-mode cell, by cell index.
    onCellClick?: (cell: number) => void
  }

  let {state: st = null, frame = null, onCellClick}: Props = $props()

  // SPRITE_BACKGROUND_IMG colors; the default theme before the first state.
  let background = $derived(
    st ? spriteColors(st.config, 'SPRITE_BACKGROUND_IMG', DEFAULT_THEME.background) : DEFAULT_THEME.background,
  )
</script>

<div class="work" data-el="WorkWindow">
  <div class="fill" data-el="View">
    <div class="work-inner" data-el="RouletterBackground" style:background={background.inner}></div>
    <Sliced sprite={COMMON_BORDER} tint={background.outer} el="Border" />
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

  .work-inner {
    position: absolute;
    inset: var(--work-inner-inset);
  }
</style>
