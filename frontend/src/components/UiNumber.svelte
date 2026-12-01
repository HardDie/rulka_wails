<!-- A number field of the plain panel style (ADR 017 §8): digits only, no clamping.
     Empty is NaN. Out of range (`error`) turns it red; the field shows the
     "Allowed: min–max" text itself only when `message` is set. -->
<script lang="ts">
  import {parseDigits, shown} from '../lib/form'
  import {t} from '../lib/i18n'

  interface Props {
    el: string
    value: number
    // The allowed range when the value is invalid.
    error?: readonly [number, number]
    // Shows the range text below the input.
    message?: boolean
    // Text after the input, not translated ("%").
    unit?: string
    oninput?: (v: number) => void
  }

  let {el, value, error, message = true, unit, oninput}: Props = $props()

  function input(e: Event) {
    const box = e.currentTarget as HTMLInputElement
    const r = parseDigits(box.value)
    box.value = r.text
    oninput?.(r.value)
  }
</script>

<span class="ui-number" data-el={el} data-invalid={error ? '' : null}>
  <input
    type="text"
    inputmode="numeric"
    spellcheck="false"
    maxlength="6"
    value={shown(value)}
    aria-invalid={error ? 'true' : 'false'}
    oninput={input}
  />
  {#if unit}<span class="unit">{unit}</span>{/if}
</span>
{#if error && message}
  <div class="error" data-el="{el}/Error" data-i18n="PORT_SET_ALLOWED">{$t('PORT_SET_ALLOWED')} {error[0]}–{error[1]}</div>
{/if}

<style>
  .ui-number {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  input {
    box-sizing: border-box;
    width: 120px;
    height: 44px;
    padding: 0 10px;
    border: 1px solid var(--ui-line);
    border-radius: var(--ui-radius);
    background: var(--ui-bg);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-font);
  }

  input:focus-visible {
    outline: 2px solid var(--ui-accent);
    outline-offset: 2px;
  }

  [data-invalid] input {
    border-color: var(--ui-danger);
    box-shadow: inset 0 0 0 1px var(--ui-danger);
  }

  .unit {
    color: var(--ui-muted);
  }

  .error {
    color: var(--ui-danger);
    font-size: var(--ui-font-small);
  }
</style>
