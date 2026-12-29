<!--
  The in-app preview of the OBS page (P4.6, ADR 017 §11.3).
  An iframe of the page URL with `?sound=0` at the card's width and the
  aspect of the chosen source size (ADR 025); the page fills it as an OBS
  source. A tall source is capped in height. No URL: a placeholder text.
  Rules: lib/obs.ts (previewSize, previewUrl).
-->
<script lang="ts">
  import {PRESETS, type SourceSize} from '../lib/obs'
  import {t} from '../lib/i18n'

  interface Props {
    // previewUrl(); null: the placeholder.
    url?: string | null
    // OBS source size; only its aspect matters.
    size?: SourceSize
  }

  let {url = null, size = PRESETS['16:9']}: Props = $props()
</script>

<div class="preview" data-el="ObsPreview" style:--aspect={size.width / size.height}>
  {#if url}
    <!-- View only: the page takes no clicks, keys or wheel. -->
    <iframe data-el="ObsPreviewFrame" src={url} title={$t('PORT_OBS_PREVIEW')} tabindex="-1" scrolling="no"></iframe>
  {:else}
    <div class="off rk-control" data-el="ObsPreviewOff" data-i18n="PORT_OBS_PREVIEW_OFF">{$t('PORT_OBS_PREVIEW_OFF')}</div>
  {/if}
</div>

<style>
  .preview {
    position: relative;
    aspect-ratio: var(--aspect);
    width: min(100%, calc(var(--aspect) * 600px));
    margin: 0 auto;
    box-sizing: border-box;
    overflow: hidden;
    background: var(--ui-bg);
  }

  iframe {
    display: block;
    width: 100%;
    height: 100%;
    border: 0;
    background: var(--color-bg);
    pointer-events: none;
  }

  .off {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0 32px;
    color: var(--ui-muted);
    font-size: var(--ui-font-small);
    line-height: 1.2;
    text-align: center;
  }
</style>
