<!-- Four timer fields (days, hours, minutes, seconds) in the plain panel style.
     Same rules as Rulka's CustomTimer fields (lib/timer.ts): two digits each,
     every keystroke sends all four; while focused the typed text stays,
     otherwise the field shows `fields` from Go. -->
<script lang="ts">
  import {t} from '../lib/i18n'
  import {FIELD_CHARS, FIELD_UNITS, formatFields, parseField, withField, type Fields} from '../lib/timer'

  interface Props {
    el: string
    fields?: readonly number[] | null
    onfields?: (f: Fields) => void
  }

  let {el, fields = null, onfields}: Props = $props()
  const NAMES = ['Days', 'Hours', 'Minutes', 'Seconds']
  let drafts = $state<(string | null)[]>([null, null, null, null])
  let shown = $derived(formatFields(fields).map((s, i) => drafts[i] ?? s))

  function input(i: number, e: Event) {
    const box = e.currentTarget as HTMLInputElement
    const r = parseField(box.value)
    drafts[i] = r.text
    box.value = r.text
    onfields?.(withField(fields, i, r.value))
  }
</script>

<div class="timer-input" data-el={el}>
  {#each NAMES as name, i (name)}
    <label class="part">
      <input
        data-el={name}
        type="text"
        inputmode="numeric"
        spellcheck="false"
        placeholder="00"
        maxlength={FIELD_CHARS}
        value={shown[i]}
        disabled={!onfields}
        oninput={(e) => input(i, e)}
        onblur={() => (drafts[i] = null)}
      />
      <span class="unit" data-i18n={FIELD_UNITS[i]}>{$t(FIELD_UNITS[i])}</span>
    </label>
  {/each}
</div>

<style>
  .timer-input {
    display: flex;
    gap: 12px;
  }

  .part {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  input {
    box-sizing: border-box;
    width: 60px;
    height: 48px;
    padding: 0;
    border: 1px solid var(--ui-line);
    border-radius: var(--ui-radius);
    background: var(--ui-bg);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-font-title);
    text-align: center;
  }

  input::placeholder {
    color: var(--ui-muted);
  }

  input:focus-visible {
    outline: 2px solid var(--ui-accent);
    outline-offset: 2px;
  }

  .unit {
    width: 24px;
    color: var(--ui-muted);
    font-size: var(--ui-font);
  }
</style>
