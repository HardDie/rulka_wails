<!--
  Home page of the panel (ADR 017 §5): what a streamer needs every time.
  Three cards: Images (load, count, last folder), Roulette (roll, stop,
  delete winner, shuffle) and the auto-roll timer (ADR 014). No settings.
  Go owns all of it; the page draws the state and forwards clicks.
-->
<script lang="ts">
  import UiButton from './UiButton.svelte'
  import UiCard from './UiCard.svelte'
  import UiField from './UiField.svelte'
  import TimerInput from './TimerInput.svelte'
  import {t} from '../lib/i18n'
  import {canDeleteWinner, canLoad, imageCount, lastFolder} from '../lib/home'
  import {TIMER_IDLE, toggleLabel, type Fields} from '../lib/timer'
  import type {State} from '../lib/model'

  interface Props {
    state?: State | null
    onOpenFolder?: () => void
    onOpenFile?: () => void
    onRoll?: () => void
    // Stop: the caller plays the stop click (Rulka's ClickSound).
    onStop?: () => void
    onDeleteWinner?: () => void
    // Regenerate: refill the cells.
    onShuffle?: () => void
    onTimerToggle?: () => void
    onTimerStop?: () => void
    onTimerDirection?: () => void
    onTimerClock?: (f: Fields) => void
    onTimerPeriod?: (f: Fields) => void
  }

  let {
    state: st = null, onOpenFolder, onOpenFile, onRoll, onStop, onDeleteWinner, onShuffle,
    onTimerToggle, onTimerStop, onTimerDirection, onTimerClock, onTimerPeriod,
  }: Props = $props()

  let tm = $derived(st?.autoRoll ?? TIMER_IDLE)
  let idle = $derived(canLoad(st))
  let folder = $derived(lastFolder(st))
  // The direction buttons: a click on the other one switches.
  const direction = (forward: boolean) => () => tm.forward !== forward && onTimerDirection?.()
</script>

<div class="home" data-el="HomePage">
  <UiCard el="HomeImages" heading="PORT_HOME_IMAGES">
    <div class="row">
      <UiButton el="LoadFolder" label="PORT_HOME_LOAD_FOLDER" disabled={!idle} onclick={onOpenFolder} />
      <UiButton el="LoadImage" label="PORT_HOME_LOAD_IMAGE" disabled={!idle} onclick={onOpenFile} />
    </div>
    <div class="fact">
      <span class="muted" data-i18n="PORT_HOME_IMAGE_COUNT">{$t('PORT_HOME_IMAGE_COUNT')}</span>
      <span class="count" data-el="ImageCount">{imageCount(st)}</span>
    </div>
    <div class="fact column">
      <span class="muted" data-i18n="PORT_HOME_LAST_FOLDER">{$t('PORT_HOME_LAST_FOLDER')}</span>
      <span class="folder" data-el="LastFolder" title={folder || null}>{folder || $t('PORT_HOME_NO_FOLDER')}</span>
    </div>
  </UiCard>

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

  <!-- Timer fields stay live: the timer is runtime state, not a setting. -->
  <UiCard el="HomeTimer" heading="PORT_TIMER_TITLE">
    <UiField el="TimerClockField" label="PORT_TIMER_CLOCK">
      <TimerInput el="TimerClock" fields={tm.clock} onfields={onTimerClock} />
    </UiField>
    <div class="row">
      <UiButton el="TimerToggle" label={toggleLabel(tm)} primary={!tm.running} onclick={onTimerToggle} />
      <UiButton el="TimerStop" label="PORT_TIMER_STOP" onclick={onTimerStop} />
    </div>
    <UiField el="TimerDirectionField" label="PORT_TIMER_DIRECTION">
      <div class="row" data-el="TimerDirection" data-forward={tm.forward}>
        <UiButton el="TimerUp" label="PORT_TIMER_COUNT_UP" pressed={tm.forward} onclick={direction(true)} />
        <UiButton el="TimerDown" label="PORT_TIMER_COUNT_DOWN" pressed={!tm.forward} onclick={direction(false)} />
      </div>
    </UiField>
    <UiField el="TimerPeriodField" label="PORT_TIMER_PERIOD" hint="PORT_TIMER_PERIOD_HINT">
      <TimerInput el="TimerPeriod" fields={tm.period} onfields={onTimerPeriod} />
    </UiField>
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

  .fact {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 12px;
    min-width: 0;
  }

  .fact.column {
    flex-direction: column;
    gap: 2px;
  }

  .muted {
    color: var(--ui-muted);
  }

  .count {
    font-size: var(--ui-font-title);
  }

  .folder {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
