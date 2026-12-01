<!--
  Home page of the panel (ADR 017 §5, ADR 018): one card, Roulette
  (roll, stop, delete winner, shuffle). No settings, no loading.
  Go owns all of it; the page draws the state and forwards clicks.
  Bottom right (P8.5): the app version, an Update button left of it,
  and the update panel that slides up over the page bottom.
-->
<script lang="ts">
  import UiButton from './UiButton.svelte'
  import UiCard from './UiCard.svelte'
  import UpdatePanel from './UpdatePanel.svelte'
  import {canDeleteWinner, canLoad} from '../lib/home'
  import type {State} from '../lib/model'
  import {UPDATE_DEFAULT, needsCheck, versionLabel, type UpdateAction, type UpdateStatus} from '../lib/update'

  interface Props {
    state?: State | null
    onRoll?: () => void
    // Stop: the caller plays the stop click (Rulka's ClickSound).
    onStop?: () => void
    onDeleteWinner?: () => void
    // Regenerate: refill the cells.
    onShuffle?: () => void
    // main.AppVersion ("X.Y.Z" or "dev") and the updater status from Go.
    version?: string
    update?: UpdateStatus
    onUpdate?: (a: UpdateAction) => void
  }

  let {
    state: st = null, onRoll, onStop, onDeleteWinner, onShuffle,
    version = '', update = UPDATE_DEFAULT, onUpdate,
  }: Props = $props()

  // The update panel; closing it does not stop a download.
  let open = $state(false)
  let opener = $state<HTMLElement | null>(null)

  function openPanel() {
    open = true
    if (needsCheck(update)) onUpdate?.('check')
  }

  function closePanel() {
    open = false
    opener?.querySelector('button')?.focus()
  }

  function keydown(e: KeyboardEvent) {
    if (open && e.key === 'Escape') {
      e.preventDefault()
      closePanel()
    }
  }

  // Roll waits for a running load.
  let idle = $derived(canLoad(st))
</script>

<svelte:window onkeydown={keydown} />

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
  <div class="foot" data-el="HomeFoot">
    <span class="opener" bind:this={opener}>
      <UiButton el="UpdateOpen" label="PORT_UPDATE_OPEN" onclick={openPanel} />
    </span>
    <span class="version" data-el="AppVersion">{versionLabel(version)}</span>
  </div>
  <UpdatePanel status={update} {open} onAction={(a) => onUpdate?.(a)} onClose={closePanel} />
</div>

<style>
  .home {
    position: relative;
    box-sizing: border-box;
    min-height: 100%;
    display: flex;
    flex-direction: column;
    gap: var(--ui-gap);
    padding: var(--ui-gap);
    font-family: var(--font-ui);
    font-size: var(--ui-font);
  }

  /* Bottom right, inside the frame ring. */
  .foot {
    margin-top: auto;
    display: flex;
    justify-content: flex-end;
    align-items: center;
    gap: 12px;
  }

  .version {
    font-size: var(--ui-font-small);
    color: var(--ui-muted);
    white-space: nowrap;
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
