<!-- The save bar of the Settings and OBS pages (ADR 017 §7.5).
     It sits below the scrolling form, at the panel bottom; it does not scroll.
     "Save changes" is enabled when the draft is dirty, valid and not saving.
     A failed save shows its text here; the draft stays for a retry. -->
<script lang="ts">
  import UiButton from './UiButton.svelte'
  import {t} from '../lib/i18n'

  interface Props {
    dirty?: boolean
    valid?: boolean
    saving?: boolean
    // Text of the last failed save; empty when fine.
    error?: string
    onSave?: () => void
  }

  let {dirty = false, valid = true, saving = false, error = '', onSave}: Props = $props()
  let note = $derived(!valid ? 'PORT_SAVE_INVALID' : dirty ? 'PORT_UNSAVED_CHANGES' : '')
</script>

<div class="save-bar" data-el="SaveBar" data-dirty={dirty ? '' : null}>
  <div class="texts">
    {#if error}
      <div class="error" data-el="SaveError">
        <span data-i18n="PORT_SAVE_FAILED">{$t('PORT_SAVE_FAILED')}</span>
        {error}
      </div>
    {/if}
    {#if note}
      <div class="note" class:bad={!valid} data-el="SaveNote" data-i18n={note}>{$t(note)}</div>
    {/if}
  </div>
  <UiButton el="SaveChanges" label="PORT_SAVE_CHANGES" primary disabled={!dirty || !valid || saving} onclick={onSave} />
</div>

<style>
  .save-bar {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: var(--ui-gap);
    /* Inside the panel frame's ring (ADR 020): 10 px on the sides and below. */
    padding: 10px calc(var(--rk-ring) + 12px) calc(var(--rk-ring) + 6px);
    border-top: 2px solid var(--rk-olive-dark);
    background: var(--ui-bg);
    font-family: var(--font-ui);
  }

  .texts {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: var(--ui-font-small);
    line-height: 1.2;
  }

  .note {
    color: var(--ui-muted);
  }

  .note.bad,
  .error {
    color: var(--ui-danger);
  }

  .error {
    overflow-wrap: anywhere;
    max-height: 66px;
    overflow: hidden;
  }
</style>
