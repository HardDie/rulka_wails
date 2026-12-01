<!--
  Home page of the panel (ADR 017 §5, ADR 018): one card, Roulette
  (roll, stop, delete winner, shuffle). No settings, no loading.
  Go owns all of it; the page draws the state and forwards clicks.
-->
<script lang="ts">
  import UiButton from './UiButton.svelte'
  import UiCard from './UiCard.svelte'
  import {canDeleteWinner, canLoad} from '../lib/home'
  import type {State} from '../lib/model'

  interface Props {
    state?: State | null
    onRoll?: () => void
    // Stop: the caller plays the stop click (Rulka's ClickSound).
    onStop?: () => void
    onDeleteWinner?: () => void
    // Regenerate: refill the cells.
    onShuffle?: () => void
  }

  let {state: st = null, onRoll, onStop, onDeleteWinner, onShuffle}: Props = $props()

  // Roll waits for a running load.
  let idle = $derived(canLoad(st))
</script>

<div class="home" data-el="HomePage">
  <UiCard el="HomeRoulette" heading="PORT_HOME_ROULETTE">
    <div class="row">
      <UiButton el="Roll" label="PORT_HOME_ROLL" primary disabled={!idle} onclick={onRoll} />
      <UiButton el="Stop" label="PORT_HOME_STOP" onclick={onStop} />
    </div>
    <!-- Widths follow the text: the Russian "Delete winner" is long. -->
    <div class="row fit">
      <!-- No click sound: Rulka's DeleteCurrentElementButton has no ClickSound. -->
      <UiButton el="DeleteWinner" label="PORT_HOME_DELETE_WINNER" disabled={!canDeleteWinner(st)} onclick={onDeleteWinner} />
      <UiButton el="Shuffle" label="PORT_HOME_SHUFFLE" onclick={onShuffle} />
    </div>
  </UiCard>
</div>

<style>
  .home {
    box-sizing: border-box;
    min-height: 100%;
    display: flex;
    flex-direction: column;
    gap: var(--ui-gap);
    padding: var(--ui-gap);
    font-family: var(--font-ui);
    font-size: var(--ui-font);
  }

  .row {
    display: flex;
    gap: 12px;
  }

  .row > :global(*) {
    flex: 1 1 0;
  }

  .row.fit > :global(*) {
    flex: 1 1 auto;
  }
</style>
