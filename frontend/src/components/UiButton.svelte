<!-- A text button in Rulka's look (ADR 020; styles/look.css). No icons.
     Rulka's contorlWindow frame; `primary` is the olive plate.
     `pressed` marks the chosen option of a group. -->
<script lang="ts">
  import {t} from '../lib/i18n'

  interface Props {
    el: string
    // i18n key of the text.
    label: string
    primary?: boolean
    disabled?: boolean
    pressed?: boolean
    onclick?: () => void
  }

  let {el, label, primary = false, disabled = false, pressed, onclick}: Props = $props()
</script>

<button
  type="button"
  class="ui-button"
  class:primary
  class:rk-control={!primary}
  class:rk-primary={primary}
  data-el={el}
  data-i18n={label}
  {disabled}
  aria-pressed={pressed}
  onclick={() => onclick?.()}
>{$t(label)}</button>

<style>
  .ui-button {
    min-height: 48px;
    padding: 6px 10px;
    line-height: 1.15;
    white-space: nowrap;
  }

  /* The chosen option of a group: the primary plate's color as text. */
  .ui-button[aria-pressed='true'] {
    color: var(--rk-olive);
  }

  .ui-button:focus-visible {
    outline: 2px solid var(--ui-accent);
    outline-offset: 2px;
  }
</style>
