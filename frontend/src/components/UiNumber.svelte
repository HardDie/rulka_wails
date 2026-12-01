<!-- A number field (ADR 017 §8) in Rulka's look (ADR 020): digits only, no clamping.
     Rulka's contorlWindow input frame, centred text; red ring when invalid.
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
    class="rk-control"
    class:rk-danger={!!error}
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
    width: 120px;
    height: 48px;
    padding: 0 12px;
    text-align: center;
  }

  input:focus-visible {
    outline: 2px solid var(--ui-accent);
    outline-offset: 2px;
  }

  .unit {
    color: var(--ui-muted);
  }

  .error {
    color: var(--ui-danger);
    font-size: var(--ui-font-small);
  }
</style>
