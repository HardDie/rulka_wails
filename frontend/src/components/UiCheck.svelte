<!-- A checkbox of the plain panel style (ADR 017 §4): box, then its i18n label. -->
<script lang="ts">
  import {t} from '../lib/i18n'

  interface Props {
    el: string
    label: string
    checked: boolean
    onchange?: (on: boolean) => void
  }

  let {el, label, checked, onchange}: Props = $props()
</script>

<label class="ui-check" data-el={el}>
  <input type="checkbox" {checked} onchange={(e) => onchange?.(e.currentTarget.checked)} />
  <span data-i18n={label}>{$t(label)}</span>
</label>

<style>
  .ui-check {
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
