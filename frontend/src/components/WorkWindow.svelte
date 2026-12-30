<!--
  The work window: background (RouletterBackground), tinted frame (View/Border)
  and the roulette strip. 1386 x 1040 reference px; the parent places it.
  The OBS page passes a larger `width` with a widened state (ADR 025).
  Props only, no Wails: the app window (Screen) and the OBS page mount it (ADR 015 §14).
  `onCellClick` is optional; without it the cells take no clicks.
-->
<script lang="ts">
  import Sliced from './Sliced.svelte'
  import SwitchFrame from './SwitchFrame.svelte'
  import SwitchHome from './SwitchHome.svelte'
  import RouletteStrip from './RouletteStrip.svelte'
  import type {State} from '../lib/model'
  import type {Frame} from '../lib/animator'
  import {centreTitle, homeState, sideways} from '../lib/strip'
  import {WORK_WIDTH} from '../lib/overlay'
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
  // Switch style (ADR 026): a console instead of the frame.
  let flat = $derived(isSwitch(st?.config))
  // Sideways the console shows a home screen around a smaller strip.
  const H = SWITCH.home
  let home = $derived(flat && st && sideways(st.config.startRotation) ? homeState(st, width ?? WORK_WIDTH, H.scale, H.cell) : null)
  const screen = `${SWITCH.margin + SWITCH.line}px ${SWITCH.margin + SWITCH.rail + SWITCH.line}px`
</script>

<div class="work" data-el="WorkWindow" style:width={width ? `${width}px` : null}>
  <div class="fill" data-el="View">
    {#if flat}
      <SwitchFrame />
    {:else}
      <div class="work-inner" data-el="RouletterBackground" style:background={background.inner}></div>
      <Sliced sprite={COMMON_BORDER} tint={background.outer} el="Border" />
    {/if}
  </div>
  {#snippet strip(x: State)}
    <!-- RouletteStrip draws CellsContainer and the arrows over the frame. -->
    <RouletteStrip
      state={x}
      offset={frame?.offset ?? x.strip.offset}
      swing={frame?.swing ?? 0}
      covers={frame?.covers}
      {onCellClick}
    />
  {/snippet}
  {#if home}
    <div class="screen" style:inset={screen}>
      <SwitchHome title={centreTitle(home)} />
      <div class="stage" style:transform="translateY({-H.up}px) scale({H.scale})">{@render strip(home)}</div>
    </div>
  {:else if st}
    {@render strip(st)}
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

  .screen {
    position: absolute;
    overflow: hidden;
    border-radius: 10px;
  }

  .stage {
    position: absolute;
    inset: 0;
  }

  .work-inner {
    position: absolute;
    inset: var(--work-inner-inset);
  }
</style>
