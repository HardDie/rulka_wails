<!-- Leaving Settings or OBS with unsaved edits (ADR 017 §7.6): Save, Discard or Stay.
     It covers the panel; Escape is Stay. A failed save shows its text and stays. -->
<script lang="ts">
  import UiButton from './UiButton.svelte'
  import {t} from '../lib/i18n'

  interface Props {
    saving?: boolean
    error?: string
    onSave?: () => void
    onDiscard?: () => void
    onStay?: () => void
  }

  let {saving = false, error = '', onSave, onDiscard, onStay}: Props = $props()
  let box: HTMLElement | undefined = $state()

  $effect(() => {
    box?.querySelector<HTMLElement>('[data-el="LeaveSave"]')?.focus()
  })
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && onStay?.()} />

<div class="backdrop" data-el="LeaveDialog">
  <div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="leave-title" aria-describedby="leave-text" bind:this={box}>
    <h2 id="leave-title" data-i18n="PORT_LEAVE_TITLE">{$t('PORT_LEAVE_TITLE')}</h2>
    <p id="leave-text" data-i18n="PORT_LEAVE_TEXT">{$t('PORT_LEAVE_TEXT')}</p>
    {#if error}
      <p class="error" data-el="LeaveError">
        <span data-i18n="PORT_SAVE_FAILED">{$t('PORT_SAVE_FAILED')}</span>
        {error}
      </p>
    {/if}
    <div class="buttons">
      <UiButton el="LeaveSave" label="PORT_LEAVE_SAVE" primary disabled={saving} onclick={onSave} />
      <UiButton el="LeaveDiscard" label="PORT_LEAVE_DISCARD" disabled={saving} onclick={onDiscard} />
      <UiButton el="LeaveStay" label="PORT_LEAVE_STAY" disabled={saving} onclick={onStay} />
    </div>
  </div>
</div>

<style>
  .backdrop {
    position: absolute;
    inset: 0;
    z-index: 10;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: var(--ui-gap);
    border-radius: var(--ui-radius);
    background: rgb(0 0 0 / 0.6);
    font-family: var(--font-ui);
  }

  .dialog {
    display: flex;
    flex-direction: column;
    gap: 12px;
    width: 100%;
    box-sizing: border-box;
    padding: var(--ui-gap);
    border: 1px solid var(--ui-line);
    border-radius: var(--ui-radius);
    background: var(--ui-card);
  }

  h2 {
    margin: 0;
    font-size: var(--ui-font-title);
    font-weight: 400;
  }

  p {
    margin: 0;
    font-size: var(--ui-font);
    line-height: 1.25;
  }

  .error {
    color: var(--ui-danger);
    font-size: var(--ui-font-small);
    overflow-wrap: anywhere;
  }

  .buttons {
    display: flex;
    gap: 12px;
  }

  .buttons > :global(*) {
    flex: 1 1 0;
  }
</style>
