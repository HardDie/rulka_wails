<!-- The OBS port field: NumberField's look (`contorlWindow` sliced, Tahoma),
     but nothing is clamped or sent while typing. Enter or blur sends a
     valid, changed port; an invalid one turns red and is dropped on blur.
     Rules: lib/obs.ts. -->
<script lang="ts">
  import Sliced from './Sliced.svelte'
  import {CONTROL_WINDOW} from '../lib/sprites'
  import {PORT_CHARS, commitPort, parsePort} from '../lib/obs'
  import {SAVE_BORDER_HOT} from '../lib/theme'

  interface Props {
    value: number
    // Box in the parent, reference px.
    left?: number
    top?: number
    width?: number
    height?: number
    size?: number
    onport?: (p: number) => void
  }

  let {value, left = 0, top = 0, width = 100, height = 48, size = 22, onport}: Props = $props()
  let draft = $state<string | null>(null)
  let shown = $derived(draft ?? String(value))
  let invalid = $derived(draft !== null && parsePort(draft).port === null)

  function input(e: Event) {
    const el = e.currentTarget as HTMLInputElement
    draft = parsePort(el.value).text
    el.value = draft
  }

  function commit() {
    if (draft === null) return
    const p = commitPort(draft, value)
    draft = null
    if (p !== null) onport?.(p)
  }
</script>

<div
  class="field"
  data-el="ObsPort"
  data-tooltip="PORT_TOOLTIP_OBS_PORT"
  data-invalid={invalid ? '' : null}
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
    maxlength={PORT_CHARS}
    value={shown}
    style:font-size="{size}px"
    style:color={invalid ? SAVE_BORDER_HOT : null}
    aria-invalid={invalid}
    data-inert={onport ? null : ''}
    oninput={input}
    onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    onblur={commit}
  />
</div>

<style>
  .field {
    position: absolute;
  }

  /* As NumberField: Text Area size -10,-10. */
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
