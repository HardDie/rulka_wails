<!--
  P6.3 stop-gap (ADR 017 §13.1): the settings part of Rulka's old tab 0
  (MainWindow), hosted on the Settings page until P6.5 builds the form.
  Rotate, the mode switchers, the filtration toggle and the eight number
  fields; the rest of MainWindow became the Home page.
  Values come from the state; every change goes to Go as a new config (lib/settings.ts).
-->
<script lang="ts">
  import GridButton from './GridButton.svelte'
  import NumberField from './NumberField.svelte'
  import {
    CELL_COUNT, FILTRATION, MAIN_FIELDS, MAIN_SETTINGS_FIELDS_TOP, ROTATE, SWITCHERS, option, switched, withFiltration,
    withValue, type Switcher,
  } from '../lib/settings'
  import {t} from '../lib/i18n'
  import type {Config} from '../lib/model'

  interface Props {
    config?: Config | null
    // Cells on the strip (state.layout.count): the "Cell count" field.
    cellCount?: number
    onRotate?: () => void
    onConfig?: (c: Config) => void
    onCellCount?: (n: number) => void
  }

  let {config = null, cellCount = 0, onRotate, onConfig, onCellCount}: Props = $props()

  const switchers: Switcher[] = [SWITCHERS.cellMode, SWITCHERS.randomMode, SWITCHERS.imageFill]

  function switcherButton(sw: Switcher, c: Config | null) {
    const i = c ? option(sw, c) : 0
    return {el: sw.el, col: sw.col, row: sw.row, icon: sw.icons[i], tooltip: sw.tooltips[i]}
  }

  let filtration = $derived(config?.imageParameters.filtation ?? false)
  const edit = (fn: (c: Config) => Config) => config && onConfig?.(fn(config))
</script>

<div class="window" data-el="MainSettings">
  <GridButton button={ROTATE} onclick={onRotate} />
  {#each switchers as sw (sw.el)}
    <GridButton button={switcherButton(sw, config)} onclick={() => edit((c) => switched(sw, c))} />
  {/each}
  <GridButton
    button={{...FILTRATION, icon: filtration ? FILTRATION.on : FILTRATION.off}}
    pressed={filtration}
    onclick={() => edit((c) => withFiltration(c, !filtration))}
  />

  <div class="numbers" data-el="NumericalBlock" style:top="{MAIN_SETTINGS_FIELDS_TOP}px">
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

  /* NumericalBlock: rows of 100x48 inputs, 52 px apart. */
  .numbers {
    position: absolute;
    left: 0;
    right: 0;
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
