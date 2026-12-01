<!--
  The update panel of Home (P8.5, ADR 021): slides up from the page bottom,
  inside the panel frame. Draws the Go status (lib/update.ts) and forwards
  the buttons; Close only hides it, a download keeps running.
-->
<script lang="ts">
  import UiButton from './UiButton.svelte'
  import {t} from '../lib/i18n'
  import {percent, progressMB, updateView, type UpdateAction, type UpdateStatus} from '../lib/update'

  interface Props {
    status: UpdateStatus
    open: boolean
    onAction?: (a: UpdateAction) => void
    onClose?: () => void
  }

  let {status, open, onAction, onClose}: Props = $props()

  let view = $derived(updateView(status))
  let pct = $derived(percent(status))
</script>

<div class="clip" data-el="UpdateClip">
  <section
    class="sheet rk-group"
    class:open
    data-el="UpdatePanel"
    data-state={status.state}
    aria-hidden={!open}
    aria-label={$t('PORT_UPDATE_TITLE')}
    inert={!open}
  >
    <h2 class="title" data-i18n="PORT_UPDATE_TITLE">{$t('PORT_UPDATE_TITLE')}</h2>
    <p class="message" data-el="UpdateMessage">
      <span data-i18n={view.message}>{$t(view.message)}</span>
      {#if view.value}<span class="value" data-el="UpdateValue">{view.value}</span>{/if}
    </p>
    {#if view.notes}
      <p class="notes">
        <span data-i18n="PORT_UPDATE_NOTES">{$t('PORT_UPDATE_NOTES')}</span>
        <span class="url" data-el="UpdateNotes">{view.notes}</span>
      </p>
    {/if}
    {#if view.progress}
      <div
        class="bar rk-control"
        data-el="UpdateProgress"
        role="progressbar"
        aria-label={$t('PORT_UPDATE_DOWNLOADING')}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct ?? undefined}
      >
        <div class="fill" class:unknown={pct === null} data-el="UpdateProgressFill" style:width="{pct ?? 100}%"></div>
      </div>
      <p class="numbers" data-el="UpdateProgressText">
        {#if pct !== null}<span>{pct}%</span>{/if}
        <span>{progressMB(status)} {$t('PORT_UPDATE_MB')}</span>
      </p>
    {/if}
    <div class="row">
      {#each view.buttons as b (b.el)}
        <UiButton el={b.el} label={b.label} primary={b.primary} onclick={() => onAction?.(b.action)} />
      {/each}
      <UiButton el="UpdateClose" label="PORT_UPDATE_CLOSE" onclick={onClose} />
    </div>
  </section>
</div>

<style>
  /* The page bottom inside the frame ring; clips the sheet while it slides. */
  .clip {
    position: absolute;
    left: var(--rk-ring);
    right: var(--rk-ring);
    bottom: var(--rk-ring);
    z-index: 1;
    overflow: hidden;
    pointer-events: none;
  }

  .sheet {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 6px 4px 10px;
    /* Under the ring too: the sprite's clear edge must not show the Update button. */
    background: var(--ui-bg);
    transform: translateY(100%);
    visibility: hidden;
    transition: transform 200ms ease-out, visibility 0s linear 200ms;
  }

  .sheet.open {
    transform: none;
    visibility: visible;
    pointer-events: auto;
    transition: transform 200ms ease-out, visibility 0s;
  }

  @media (prefers-reduced-motion: reduce) {
    .sheet,
    .sheet.open {
      transition: none;
    }
  }

  .title {
    margin: 0;
    font-size: var(--ui-font-title);
    font-weight: 400;
    line-height: 1.2;
    text-align: center;
  }

  .message,
  .notes,
  .numbers {
    margin: 0;
    line-height: 1.25;
    overflow-wrap: anywhere;
  }

  .value {
    color: var(--rk-olive);
  }

  .notes,
  .numbers {
    font-size: var(--ui-font-small);
    color: var(--ui-muted);
  }

  .url {
    user-select: text;
  }

  .numbers {
    display: flex;
    justify-content: space-between;
    gap: 12px;
  }

  /* Rulka's olive field with an olive fill, as its sliders. */
  .bar {
    height: 32px;
    padding: 6px;
  }

  .fill {
    height: 100%;
    background: var(--rk-olive);
    box-shadow: 0 0 0 2px #000;
    transition: width 100ms linear;
  }

  /* Unknown size: a dim full bar. */
  .fill.unknown {
    opacity: 0.4;
  }

  @media (prefers-reduced-motion: reduce) {
    .fill {
      transition: none;
    }
  }

  .row {
    display: flex;
    gap: 12px;
  }

  .row > :global(*) {
    flex: 1 1 auto;
  }
</style>
