<!--
  P6.2 stop-gap (ADR 017 §13.1.3): a plain "Save changes" button that writes
  config.json (Roulette.SaveConfig), as the old top-right Save button did.
  It sits at the bottom of the panel. Replaced by the Save bar in P6.5.
-->
<script lang="ts">
  import {t} from '../lib/i18n'

  interface Props {
    // The config changed since the last save.
    unsaved?: boolean
    onSave?: () => void
  }

  let {unsaved = false, onSave}: Props = $props()
</script>

<div class="plain-save" data-el="PlainSave">
  {#if unsaved}
    <span class="note" data-el="PlainSaveNote" data-i18n="PORT_UNSAVED_CHANGES">{$t('PORT_UNSAVED_CHANGES')}</span>
  {/if}
  <button
    type="button"
    class:primary={unsaved}
    data-el="PlainSaveButton"
    data-i18n="PORT_SAVE_CHANGES"
    data-unsaved={unsaved ? '' : null}
    onclick={() => onSave?.()}
  >{$t('PORT_SAVE_CHANGES')}</button>
</div>

<style>
  .plain-save {
    position: absolute;
    left: var(--ui-gap);
    right: var(--ui-gap);
    bottom: var(--ui-gap);
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: var(--ui-gap);
    font-family: var(--font-ui);
  }

  .note {
    color: var(--ui-muted);
    font-size: var(--ui-font-small);
  }

  button {
    padding: 8px var(--ui-gap);
    border: 1px solid var(--ui-line);
    border-radius: var(--ui-radius);
    background: var(--ui-card);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-font);
    cursor: pointer;
  }

  button.primary {
    border-color: var(--ui-accent);
    background: var(--ui-accent);
    color: var(--ui-on-accent);
  }

  button:focus-visible {
    outline: 2px solid var(--ui-accent);
    outline-offset: 2px;
  }
</style>
