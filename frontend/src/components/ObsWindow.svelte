<!--
  Tab 2 (port only, ADR 016): the OBS overlay server.
  Toggle and copy buttons on the 68 px grid, status dot, port field, the page URL.
  Rulka sprites and text styles only. Rules: lib/obs.ts.
  P6.5: toggle and port edit the settings draft; the Save bar applies them.
  Below 272 px: the in-app preview of the page (P4.6), only while tab 2 is open.
-->
<script lang="ts">
  import GridButton from './GridButton.svelte'
  import PortField from './PortField.svelte'
  import ObsPreview from './ObsPreview.svelte'
  import {DOT_COLORS, OBS_BUTTONS, OBS_DEFAULT, previewUrl, statusKey, toggleButton, type ObsStatus} from '../lib/obs'
  import {t} from '../lib/i18n'

  interface Props {
    // Draft values (ADR 017 §7): Save applies them.
    enabled?: boolean
    port?: number
    status?: ObsStatus
    onToggle?: () => void
    onPort?: (p: number) => void
    // Resolves true when the URL is on the clipboard.
    onCopy?: () => Promise<boolean>
    // Tab 2 is shown; a hidden window drops the preview and its stream.
    open?: boolean
  }

  let {enabled = false, port, status = OBS_DEFAULT, onToggle, onPort, onCopy, open = true}: Props = $props()

  // "Copied" for a moment after a successful copy.
  let copied = $state(false)
  let timer: ReturnType<typeof setTimeout> | undefined

  async function copy() {
    if (!onCopy) return
    const ok = await onCopy()
    clearTimeout(timer)
    copied = ok
    if (ok) timer = setTimeout(() => (copied = false), 1500)
  }

  $effect(() => () => clearTimeout(timer))
</script>

<div class="window" data-el="ObsWindow">
  <GridButton button={toggleButton(enabled)} pressed={enabled} onclick={onToggle} />
  <GridButton button={OBS_BUTTONS.copy} onclick={onCopy && copy} />

  <!-- The error text is the dot's tooltip; otherwise the state name. -->
  <div
    class="status"
    data-el="ObsStatus"
    data-state={status.state}
    data-tooltip={status.error ? null : statusKey(status)}
    data-tooltip-text={status.error || null}
  >
    <span class="dot" data-el="ObsStatusDot" style:background={DOT_COLORS[status.state]}></span>
    <span class="label" data-i18n={statusKey(status)}>{$t(statusKey(status))}</span>
  </div>

  <PortField value={port ?? status.port} top={80} onport={onPort} />
  <div class="field-name" data-el="ObsPort/FieldName" data-i18n="PORT_OBS_PORT">{$t('PORT_OBS_PORT')}</div>

  <div class="url" data-el="ObsUrl">{status.url}</div>
  {#if copied}
    <div class="note" data-el="ObsCopied" data-i18n="PORT_OBS_COPIED">{$t('PORT_OBS_COPIED')}</div>
  {/if}
  {#if status.error}
    <div class="note error" data-el="ObsError" style:color={DOT_COLORS.error}>{status.error}</div>
  {/if}

  <ObsPreview url={previewUrl(status, open)} />
</div>

<style>
  .window {
    position: absolute;
    inset: 0;
  }

  /* Right of the two buttons: columns 2 to 5 of row 0. */
  .status {
    position: absolute;
    left: 136px;
    top: 0;
    width: 268px;
    height: 64px;
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .dot {
    flex: none;
    width: 24px;
    height: 24px;
    margin-left: 8px;
    border-radius: 50%;
  }

  .label,
  .field-name {
    font-size: var(--font-size-label);
    white-space: nowrap;
  }

  /* As MainWindow's NumericalBlock: 100x48 input, name 10 px right of it. */
  .field-name {
    position: absolute;
    left: 110px;
    top: 79px;
    height: 50px;
    display: flex;
    align-items: center;
  }

  .url {
    position: absolute;
    left: 0;
    top: 144px;
    width: 404px;
    font-size: 20px;
    line-height: 1.2;
    overflow-wrap: anywhere;
    user-select: text;
  }

  .note {
    position: absolute;
    left: 0;
    top: 176px;
    width: 404px;
    font-size: 16px;
    line-height: 1.2;
    overflow-wrap: anywhere;
  }

  .error {
    top: 200px;
    max-height: 60px;
    overflow: hidden;
  }
</style>
