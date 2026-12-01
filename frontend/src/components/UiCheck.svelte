<!-- A checkbox in Rulka's look (ADR 020): the real input over a drawn
     contorlWindow box (styles/look.css .rk-choice), then its i18n label. -->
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

<label class="ui-check rk-choice" data-el={el}>
  <input type="checkbox" {checked} onchange={(e) => onchange?.(e.currentTarget.checked)} />
  <span class="box rk-control" aria-hidden="true"></span>
  <span data-i18n={label}>{$t(label)}</span>
</label>
