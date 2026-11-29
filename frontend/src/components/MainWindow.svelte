<!-- Tab 0 (MainWindow): load, roll and stop buttons, mode switchers, the
     auto-roll timer, and the eight number fields. Values come from the
     state; every change goes to Go as a new config (lib/settings.ts). -->
<script lang="ts">
  import GridButton from './GridButton.svelte'
  import NumberField from './NumberField.svelte'
  import Sliced from './Sliced.svelte'
  import TimerFields from './TimerFields.svelte'
  import {MAIN_LOAD_BUTTONS} from '../lib/contentList'
  import {
    CELL_COUNT, FILTRATION, MAIN_BUTTONS, MAIN_FIELDS, SWITCHERS, option, switched, withFiltration, withValue,
    type Switcher,
  } from '../lib/settings'
  import {CONTROL_WINDOW} from '../lib/sprites'
  import {t} from '../lib/i18n'
  import type {Config} from '../lib/model'
  import {TIMER_IDLE, directionIcon, playIcon, type Fields, type TimerState} from '../lib/timer'
  import pause from '../assets/icons/pause.png'

  interface Props {
    config?: Config | null
    // Cells on the strip (state.layout.count): the "Cell count" field.
    cellCount?: number
    onOpenFile?: () => void
    onOpenFolder?: () => void
    onRoll?: () => void
    onStop?: () => void
    onRotate?: () => void
    onRegenerate?: () => void
    onDeleteWinner?: () => void
    onConfig?: (c: Config) => void
    onCellCount?: (n: number) => void
    // Auto-roll timer (state.autoRoll) and its controls.
    timer?: TimerState | null
    onTimerToggle?: () => void
    onTimerStop?: () => void
    onTimerDirection?: () => void
    onTimerClock?: (f: Fields) => void
    onTimerPeriod?: (f: Fields) => void
  }

  let {
    config = null, cellCount = 0, onOpenFile, onOpenFolder, onRoll, onStop, onRotate, onRegenerate, onDeleteWinner, onConfig,
    onCellCount, timer = null, onTimerToggle, onTimerStop, onTimerDirection, onTimerClock, onTimerPeriod,
  }: Props = $props()

  let tm = $derived(timer ?? TIMER_IDLE)

  const switchers: Switcher[] = [SWITCHERS.cellMode, SWITCHERS.randomMode, SWITCHERS.imageFill]

  function switcherButton(sw: Switcher, c: Config | null) {
    const i = c ? option(sw, c) : 0
    return {el: sw.el, col: sw.col, row: sw.row, icon: sw.icons[i], tooltip: sw.tooltips[i]}
  }

  let filtration = $derived(config?.imageParameters.filtation ?? false)
  const edit = (fn: (c: Config) => Config) => config && onConfig?.(fn(config))
</script>

<div class="window" data-el="MainWindow">
  <GridButton button={MAIN_LOAD_BUTTONS.file} onclick={onOpenFile} />
  <GridButton button={MAIN_LOAD_BUTTONS.folder} onclick={onOpenFolder} />
  <!-- Delete winner: no ClickSound in Rulka, so no sound. -->
  <GridButton button={MAIN_BUTTONS.remove} onclick={onDeleteWinner} />
  <GridButton button={MAIN_BUTTONS.regenerate} onclick={onRegenerate} />
  <GridButton button={MAIN_BUTTONS.roll} onclick={onRoll} />

  <GridButton button={MAIN_BUTTONS.rotate} onclick={onRotate} />
  {#each switchers as sw (sw.el)}
    <GridButton button={switcherButton(sw, config)} onclick={() => edit((c) => switched(sw, c))} />
  {/each}
  <GridButton
    button={{...FILTRATION, icon: filtration ? FILTRATION.on : FILTRATION.off}}
    pressed={filtration}
    onclick={() => edit((c) => withFiltration(c, !filtration))}
  />
  <GridButton button={MAIN_BUTTONS.stop} onclick={onStop} />

  <!-- Auto-roll timer (Mechanics §9): Go ticks it (ADR 014). -->
  <div class="timer" data-el="TriggerTimer" style:left="0" style:height="132px">
    <div class="timer-border" data-el="TriggerTimer/Border">
      <Sliced sprite={CONTROL_WINDOW} />
      <TimerFields fields={tm.clock} onfields={onTimerClock} />
    </div>
    <button type="button" class="timer-button" data-el="StartTimerForward" data-tooltip="TOOLTIP_TIMER_PLAY_PAUSE"
      data-running={tm.running ? '' : null} data-inert={onTimerToggle ? null : ''} style:left="0" onclick={() => onTimerToggle?.()}>
      <img src={playIcon(tm)} alt="" />
    </button>
    <button type="button" class="timer-button" data-el="StopTimer" data-tooltip="SOUND_TIMER_END" data-inert={onTimerStop ? null : ''} style:left="68px"
      onclick={() => onTimerStop?.()}>
      <img src={pause} alt="" />
    </button>
    <button type="button" class="timer-button" data-el="StartTimerBackward" data-tooltip="TOOLTIP_TIMER_BACK"
      aria-pressed={tm.forward} data-inert={onTimerDirection ? null : ''} style:left="136px" onclick={() => onTimerDirection?.()}>
      <img src={directionIcon(tm)} alt="" />
    </button>
  </div>
  <div class="timer" data-el="Period" style:left="204px" style:height="137px">
    <div class="timer-border" data-el="Period/Border">
      <Sliced sprite={CONTROL_WINDOW} />
      <TimerFields fields={tm.period} onfields={onTimerPeriod} />
    </div>
    <div class="timer-name" data-el="TimerName" data-i18n="TOOLTIP_TRIGGER_PERIOD">{$t('TOOLTIP_TRIGGER_PERIOD')}</div>
  </div>

  <div class="numbers" data-el="NumericalBlock">
    {#each MAIN_FIELDS as f, i (f.el)}
      <div class="row" style:top="{i * 52}px">
        {#if f.el === CELL_COUNT}
          <NumberField field={f} value={cellCount} onvalue={onCellCount && ((n) => onCellCount(n))} />
        {:else}
          <NumberField
            field={f}
            value={config ? f.get(config) : 0}
            onvalue={onConfig && ((v) => edit((c) => withValue(c, f, v)))}
          />
        {/if}
        <div class="field-name" data-el="{f.el}/FieldName" data-i18n={f.label}>{$t(f.label!)}</div>
      </div>
    {/each}
  </div>
</div>

<style>
  .window {
    position: absolute;
    inset: 0;
  }

  button {
    padding: 0;
    border: 0;
    background: none;
  }

  img {
    display: block;
    width: 100%;
    height: 100%;
  }

  /* TriggerTimer 200x132 and Period 200x137 at grid row 2. */
  .timer {
    position: absolute;
    top: 136px;
    width: 200px;
  }

  .timer-border {
    position: absolute;
    left: 0;
    top: 0;
    width: 200px;
    height: 64px;
  }

  .timer-button {
    position: absolute;
    top: 68px;
    width: var(--button-size);
    height: var(--button-size);
  }

  /* TimerName: top centre, pos 0,-68, 200x64, text centre/top. */
  .timer-name {
    position: absolute;
    left: 0;
    top: 68px;
    width: 200px;
    height: 64px;
    font-size: var(--font-size-label);
    line-height: 1.2;
    text-align: center;
  }

  /* NumericalBlock: rows of 100x48 inputs, 52 px apart. */
  .numbers {
    position: absolute;
    left: 0;
    right: 0;
    top: 272px;
  }

  .row {
    position: absolute;
    left: 0;
    width: 100px;
    height: 48px;
  }

  /* FieldName: right-middle anchor, pos 10,0, 294.5x50, left/middle. */
  .field-name {
    position: absolute;
    left: 110px;
    top: -1px;
    width: 294.5px;
    height: 50px;
    display: flex;
    align-items: center;
    font-size: var(--font-size-label);
    white-space: nowrap;
  }
</style>
