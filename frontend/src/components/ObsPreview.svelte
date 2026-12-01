<!--
  The in-app preview of the OBS page (P4.6, ADR 017 §11.3).
  An iframe of the page URL with `?sound=0` at the card's width and the
  work window's aspect; the page fits its window into it as into an OBS
  source. No URL: a placeholder text. Rules: lib/obs.ts (PREVIEW_ASPECT, previewUrl).
-->
<script lang="ts">
  import {PREVIEW_ASPECT} from '../lib/obs'
  import {t} from '../lib/i18n'

  interface Props {
    // previewUrl(); null: the placeholder.
    url?: string | null
  }

  let {url = null}: Props = $props()
</script>

<div class="preview" data-el="ObsPreview" style:aspect-ratio={PREVIEW_ASPECT}>
  {#if url}
    <!-- View only: the page takes no clicks, keys or wheel. -->
    <iframe data-el="ObsPreviewFrame" src={url} title={$t('PORT_OBS_PREVIEW')} tabindex="-1" scrolling="no"></iframe>
  {:else}
    <div class="off" data-el="ObsPreviewOff" data-i18n="PORT_OBS_PREVIEW_OFF">{$t('PORT_OBS_PREVIEW_OFF')}</div>
  {/if}
</div>

<style>
  .preview {
    position: relative;
    width: 100%;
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
    border: 1px dashed var(--ui-line);
    border-radius: var(--ui-radius);
    color: var(--ui-muted);
    font-size: var(--ui-font-small);
    line-height: 1.2;
    text-align: center;
  }
</style>
