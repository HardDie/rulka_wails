<!-- A one-of-many group of the plain panel style (ADR 017 §4): text radios, no icons.
     Option `label` is an i18n key; `text` is shown as is (degrees). -->
<script lang="ts" generics="V extends string | number">
  import {t} from '../lib/i18n'

  interface Option {
    value: V
    label?: string
    text?: string
  }

  interface Props {
    el: string
    options: readonly Option[]
    value: V | undefined
    // Options in one row; otherwise one per line.
    row?: boolean
    onchange?: (v: V) => void
  }

  let {el, options, value, row = false, onchange}: Props = $props()
</script>

<div class="ui-radio" class:row data-el={el} role="radiogroup">
  {#each options as o (o.value)}
    <label class="option" data-el="{el}/{o.value}">
      <input type="radio" name={el} value={o.value} checked={o.value === value} onchange={() => onchange?.(o.value)} />
      {#if o.label}
        <span data-i18n={o.label}>{$t(o.label)}</span>
      {:else}
        <span>{o.text}</span>
      {/if}
    </label>
  {/each}
</div>

<style>
  .ui-radio {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .ui-radio.row {
    flex-direction: row;
    flex-wrap: wrap;
    gap: 6px 20px;
  }

  .option {
    display: flex;
    align-items: center;
    gap: 10px;
    cursor: pointer;
  }

  input {
    width: 22px;
    height: 22px;
    margin: 0;
    accent-color: var(--ui-accent);
    cursor: pointer;
  }

  input:focus-visible {
    outline: 2px solid var(--ui-accent);
    outline-offset: 2px;
  }
</style>
