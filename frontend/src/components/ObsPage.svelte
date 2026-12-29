<!--
  The OBS page (ADR 017 §11): the overlay controls in Rulka's look (ADR 020).
  Card "OBS page": Enabled and Port edit the settings draft; the Save bar
  below the page sends them with the rest of the form (Settings.Save).
  Cards "Status" and "Preview" show the applied server, not the draft:
  status, URL, Copy (Go clipboard) and the page in an iframe.
  Card "Size" (ADR 025) shows the numbers to type into the OBS source and
  shapes the preview; it is not part of the form.
  Rules: lib/obs.ts, lib/form.ts.
-->
<script lang="ts">
  import UiCard from './UiCard.svelte'
  import UiField from './UiField.svelte'
  import UiNumber from './UiNumber.svelte'
  import UiCheck from './UiCheck.svelte'
  import UiRadio from './UiRadio.svelte'
  import UiButton from './UiButton.svelte'
  import ObsPreview from './ObsPreview.svelte'
  import {PORT, withOverlay, type Draft, type Errors} from '../lib/form'
  import {OBS_DEFAULT, PRESETS, previewSize, previewUrl, SIZE_RANGE, sizeError, statusKey, type ObsStatus, type Shape, type SourceSize} from '../lib/obs'
  import {t} from '../lib/i18n'

  interface Props {
    draft: Draft | null
    errors?: Errors
    onchange?: (d: Draft) => void
    // The server as Go reports it (applied settings).
    status?: ObsStatus
    // Resolves true when the URL is on the clipboard.
    onCopy?: () => Promise<boolean>
  }

  let {draft, errors = {}, onchange, status = OBS_DEFAULT, onCopy}: Props = $props()

  // "Copied" for a moment after a successful copy.
  const COPIED_MS = 1500
  let copied = $state(false)
  let timer: ReturnType<typeof setTimeout> | undefined

  async function copy() {
    if (!onCopy) return
    const ok = await onCopy()
    clearTimeout(timer)
    copied = ok
    if (ok) timer = setTimeout(() => (copied = false), COPIED_MS)
  }

  $effect(() => () => clearTimeout(timer))

  const SHAPES: {value: Shape; text?: string; label?: string}[] = [
    {value: '16:9', text: '16:9'},
    {value: '4:3', text: '4:3'},
    {value: 'custom', label: 'PORT_OBS_SIZE_CUSTOM'},
  ]
  const SIDES = [
    {key: 'width', el: 'sourceWidth', label: 'PORT_OBS_WIDTH'},
    {key: 'height', el: 'sourceHeight', label: 'PORT_OBS_HEIGHT'},
  ] as const
  let shape = $state<Shape>('16:9')
  // The size shown; "Custom" starts from the last preset.
  let size = $state.raw<SourceSize>(PRESETS['16:9'])
  // The last valid size.
  let preview = $state.raw<SourceSize>(PRESETS['16:9'])

  function setSize(s: SourceSize) {
    size = s
    preview = previewSize(s, preview)
  }

  function setShape(v: Shape) {
    shape = v
    setSize(v === 'custom' ? preview : PRESETS[v])
  }
</script>

<div class="obs" data-el="ObsPage">
  {#if draft}
    <UiCard el="ObsSettings" heading="PORT_OBS_GROUP_PAGE">
      <UiCheck el="ObsEnabled" label="PORT_OBS_ENABLED" checked={draft.overlay.enabled}
        onchange={(enabled) => onchange?.(withOverlay(draft!, {enabled}))} />
      <div class="port" data-el="portField" role="group" aria-labelledby="portField-label">
        <span id="portField-label" data-i18n="PORT_OBS_PORT">{$t('PORT_OBS_PORT')}</span>
        <UiNumber el={PORT.id} value={PORT.get(draft)} error={errors[PORT.id]} message={false}
          oninput={(v) => onchange?.(PORT.set(draft!, v))} />
      </div>
      {#if errors[PORT.id]}
        <div class="error" data-el="port/Error" data-i18n="PORT_SET_ALLOWED">
          {$t('PORT_SET_ALLOWED')} {errors[PORT.id][0]}–{errors[PORT.id][1]}
        </div>
      {/if}
      <div class="hint" data-el="ObsSettingsHint" data-i18n="PORT_OBS_SAVE_HINT">{$t('PORT_OBS_SAVE_HINT')}</div>
    </UiCard>
  {/if}

  <UiCard el="ObsStatusCard" heading="PORT_OBS_GROUP_STATUS">
    <div class="status" data-el="ObsStatusRow">
      <span class="state" data-el="ObsStatus" data-state={status.state}>
        <span class="dot" data-el="ObsStatusDot"></span>
        <span data-i18n={statusKey(status)}>{$t(statusKey(status))}</span>
      </span>
      <span class="url" data-el="ObsUrl">{status.url}</span>
    </div>
    {#if status.error}
      <div class="error" data-el="ObsError">{status.error}</div>
    {/if}
    <div class="row">
      <UiButton el="ObsCopy" label="PORT_OBS_COPY" disabled={!onCopy} onclick={copy} />
      {#if copied}
        <span class="copied" data-el="ObsCopied" data-i18n="PORT_OBS_COPIED">{$t('PORT_OBS_COPIED')}</span>
      {/if}
    </div>
    <div class="hint" data-el="ObsSoundHint" data-i18n="PORT_OBS_SOUND_HINT">{$t('PORT_OBS_SOUND_HINT')}</div>
  </UiCard>

  <UiCard el="ObsSizeCard" heading="PORT_OBS_GROUP_SIZE">
    <UiRadio el="ObsShape" row options={SHAPES} value={shape} onchange={setShape} />
    <div class="hint" data-el="ObsSizeHint" data-i18n="PORT_OBS_SIZE_HINT">{$t('PORT_OBS_SIZE_HINT')}</div>
    <div class="sides">
      {#each SIDES as s (s.key)}
        <div class="side" role="group" aria-labelledby="{s.el}-label">
          <span id="{s.el}-label" data-i18n={s.label}>{$t(s.label)}</span>
          {#if shape === 'custom'}
            <UiNumber el={s.el} value={size[s.key]} error={sizeError(size[s.key])} message={false}
              oninput={(v) => setSize({...size, [s.key]: v})} />
          {:else}
            <span class="value" data-el={s.el}>{size[s.key]}</span>
          {/if}
        </div>
      {/each}
    </div>
    {#if sizeError(size.width) || sizeError(size.height)}
      <div class="error" data-el="ObsSize/Error" data-i18n="PORT_SET_ALLOWED">
        {$t('PORT_SET_ALLOWED')} {SIZE_RANGE[0]}–{SIZE_RANGE[1]}
      </div>
    {/if}
  </UiCard>

  <UiCard el="ObsPreviewCard" heading="PORT_OBS_GROUP_PREVIEW">
    <ObsPreview url={previewUrl(status)} size={preview} />
  </UiCard>
</div>

<style>
  .obs {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: var(--ui-gap);
    padding: var(--ui-gap);
    font-family: var(--font-ui);
    font-size: var(--ui-font);
  }

  .port {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .sides {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 20px;
  }

  .side {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  /* Four digits: both fields fit one row. */
  .side :global(input) {
    width: 92px;
  }

  .value {
    user-select: text;
    -webkit-user-select: text;
    cursor: text;
  }

  .status {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    column-gap: var(--ui-gap);
    row-gap: 6px;
  }

  .state {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .dot {
    flex: none;
    /* A pixel square with a black edge, like Rulka's sliderFill. */
    width: 14px;
    height: 14px;
    box-shadow: 0 0 0 2px #000;
    background: var(--ui-muted);
  }

  [data-state='running'] .dot {
    background: var(--ui-accent);
  }

  [data-state='error'] .dot {
    background: var(--ui-danger);
  }

  .url {
    overflow-wrap: anywhere;
    user-select: text;
    -webkit-user-select: text;
    cursor: text;
  }

  .row {
    display: flex;
    align-items: center;
    gap: var(--ui-gap);
  }

  .copied {
    color: var(--ui-accent);
  }

  .error {
    color: var(--ui-danger);
    font-size: var(--ui-font-small);
    line-height: 1.2;
    overflow-wrap: anywhere;
  }

  .hint {
    color: var(--ui-muted);
    font-size: var(--ui-font-small);
    line-height: 1.2;
  }
</style>
