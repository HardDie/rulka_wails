<!--
  Tab 2: the in-app preview of the OBS page (P4.6, ADR 016).
  An iframe of the page URL with `?sound=0`; the page fits its work window
  into the box as into an OBS source. No URL: a placeholder in Rulka's
  viewer style. Rules: lib/obs.ts (PREVIEW, previewUrl).
-->
<script lang="ts">
  import Sliced from './Sliced.svelte'
  import {DOT_COLORS, PREVIEW} from '../lib/obs'
  import {COMMON_BORDER} from '../lib/sprites'
  import {VIEWER_FILL} from '../lib/theme'
  import {t} from '../lib/i18n'

  interface Props {
    // previewUrl(); null: the placeholder.
    url?: string | null
  }

  let {url = null}: Props = $props()
</script>

<div
  class="preview"
  data-el="ObsPreview"
  style:top="{PREVIEW.top}px"
  style:width="{PREVIEW.width}px"
  style:height="{PREVIEW.height}px"
>
  {#if url}
    <!-- View only: the page takes no clicks, keys or wheel. -->
    <iframe data-el="ObsPreviewFrame" src={url} title={$t('PORT_OBS_PREVIEW')} tabindex="-1" scrolling="no"></iframe>
  {:else}
    <div class="fill" style:background={VIEWER_FILL}></div>
    <Sliced sprite={COMMON_BORDER} tint={DOT_COLORS.stopped} el="ObsPreviewBorder" />
    <div class="text" data-el="ObsPreviewOff" data-i18n="PORT_OBS_PREVIEW_OFF" style:color={DOT_COLORS.stopped}>
      {$t('PORT_OBS_PREVIEW_OFF')}
    </div>
  {/if}
</div>

<style>
  .preview {
    position: absolute;
    left: 0;
    overflow: hidden;
  }

  iframe {
    display: block;
    width: 100%;
    height: 100%;
    border: 0;
    background: var(--color-bg);
    pointer-events: none;
  }

  .fill {
    position: absolute;
    inset: 0;
  }

  .text {
    position: absolute;
    inset: 0;
    padding: 0 32px;
    display: flex;
    align-items: center;
    justify-content: center;
    text-align: center;
    font-size: var(--font-size-label);
    line-height: 1.2;
  }
</style>
