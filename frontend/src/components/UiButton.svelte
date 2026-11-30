<!-- A text button of the plain panel style (ADR 017 §4). No icons.
     `primary` uses the accent fill; `pressed` marks the chosen option of a group. -->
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
  data-el={el}
  data-i18n={label}
  {disabled}
  aria-pressed={pressed}
  onclick={() => onclick?.()}
>{$t(label)}</button>

<style>
  .ui-button {
    min-height: 48px;
    padding: 6px 12px;
    border: 1px solid var(--ui-line);
    border-radius: var(--ui-radius);
    background: var(--ui-bg);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-font);
    line-height: 1.15;
    white-space: nowrap;
    cursor: pointer;
  }

  .ui-button:hover:not(:disabled) {
    border-color: var(--ui-muted);
  }

  .primary {
    border-color: var(--ui-accent);
    background: var(--ui-accent);
    color: var(--ui-on-accent);
  }

  /* The chosen option of a group: accent frame, not the primary fill. */
  .ui-button[aria-pressed='true'] {
    border-color: var(--ui-accent);
    box-shadow: inset 0 0 0 1px var(--ui-accent);
  }

  .primary:hover:not(:disabled) {
    border-color: var(--ui-text);
  }

  .ui-button:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .ui-button:focus-visible {
    outline: 2px solid var(--ui-accent);
    outline-offset: 2px;
  }
</style>
