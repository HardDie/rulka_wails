<!-- A Rulka number input (TMP_InputField, integer, `contorlWindow` sliced).
     The parent places it. Parsing and clamping live in lib/settings.ts:
     every keystroke sends the clamped value, like onValueChanged in Rulka.
     While focused the typed text stays; otherwise the field shows `value`. -->
<script lang="ts">
  import Sliced from './Sliced.svelte'
  import {CONTROL_WINDOW} from '../lib/sprites'
  import {formatValue, parseInput, sanitize, type NumField} from '../lib/settings'

  interface Props {
    field: NumField
    value: number
    // Box in the parent, reference px.
    left?: number
    top?: number
    width?: number
    height?: number
    // Text size in reference px (22 on tab 0, 16 on tab 5).
    size?: number
    onvalue?: (v: number) => void
  }

  let {field, value, left = 0, top = 0, width = 100, height = 48, size = 22, onvalue}: Props = $props()
  let draft = $state<string | null>(null)
  let shown = $derived(draft ?? formatValue(value, field.percent))

  function input(e: Event) {
    const el = e.currentTarget as HTMLInputElement
    const r = parseInput(sanitize(el.value, field.chars), field)
    draft = r.text
    el.value = r.text
    if (r.value !== null) onvalue?.(r.value)
  }
</script>

<div
  class="field"
  data-el={field.el}
  style:left="{left}px"
  style:top="{top}px"
  style:width="{width}px"
  style:height="{height}px"
>
  <Sliced sprite={CONTROL_WINDOW} />
  <input
    type="text"
    inputmode="numeric"
    spellcheck="false"
    maxlength={field.chars}
    value={shown}
    style:font-size="{size}px"
    data-inert={onvalue ? null : ''}
    oninput={input}
    onblur={() => (draft = null)}
  />
</div>

<style>
  .field {
    position: absolute;
  }

  /* Text Area: size -10,-10. */
  input {
    position: absolute;
    left: 5px;
    top: 5px;
    width: calc(100% - 10px);
    height: calc(100% - 10px);
    box-sizing: border-box;
    padding: 0;
    border: 0;
    outline: none;
    background: none;
    color: var(--color-text);
    font-family: var(--font-ui);
    text-align: center;
  }
</style>
