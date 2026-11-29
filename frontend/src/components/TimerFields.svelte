<!-- The four fields of a CustomTimer (Days:Hours:Minutes:Seconds): integer
     TMP_InputFields of 2 chars, no frame of their own. Every keystroke sends
     the fields (Rulka reads the texts at start); while focused the typed
     text stays, otherwise the field shows `fields`. Logic: lib/timer.ts. -->
<script lang="ts">
  import {FIELD_CHARS, formatFields, parseField, withField, type Fields} from '../lib/timer'

  interface Props {
    fields?: readonly number[] | null
    onfields?: (f: Fields) => void
  }

  let {fields = null, onfields}: Props = $props()
  const NAMES = ['Days', 'Hours', 'Minutes', 'Seconds']
  let drafts = $state<(string | null)[]>([null, null, null, null])
  let shown = $derived(formatFields(fields).map((t, i) => drafts[i] ?? t))

  function input(i: number, e: Event) {
    const el = e.currentTarget as HTMLInputElement
    const r = parseField(el.value)
    drafts[i] = r.text
    el.value = r.text
    onfields?.(withField(fields, i, r.value))
  }
</script>

<div class="digits" data-el="Content">
  {#each NAMES as name, i (name)}
    {#if i > 0}<span class="divider">:</span>{/if}
    <input
      class="digit"
      data-el={name}
      type="text"
      inputmode="numeric"
      spellcheck="false"
      placeholder="00"
      maxlength={FIELD_CHARS}
      value={shown[i]}
      data-inert={onfields ? null : ''}
      oninput={(e) => input(i, e)}
      onblur={() => (drafts[i] = null)}
    />
  {/each}
</div>

<style>
  /* Content: pos -1,0 size -38,-20; horizontal layout of 34+10 px cells. */
  .digits {
    position: absolute;
    left: 18px;
    top: 10px;
    width: 162px;
    height: 44px;
    display: flex;
    font-size: 26px;
    line-height: 44px;
    text-align: center;
  }

  .digit {
    width: 34px;
    height: 44px;
    padding: 0;
    border: 0;
    outline: none;
    background: none;
    color: var(--color-text);
    font: inherit;
    text-align: center;
  }

  /* Placeholder: "00", #848484. */
  .digit::placeholder {
    color: #848484;
  }

  .divider {
    width: 10px;
  }
</style>
