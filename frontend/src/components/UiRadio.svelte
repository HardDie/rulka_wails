<!-- A one-of-many group in Rulka's look (ADR 020): text radios, no icons;
     real inputs over drawn boxes (styles/look.css .rk-choice).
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
    <label class="option rk-choice" data-el="{el}/{o.value}">
      <input type="radio" name={el} value={o.value} checked={o.value === value} onchange={() => onchange?.(o.value)} />
      <span class="box rk-control" aria-hidden="true"></span>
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
</style>
