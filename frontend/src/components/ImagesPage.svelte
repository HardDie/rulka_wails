<!--
  Images page of the panel (ADR 017 §6, P6.4): see and edit the loaded list.
  A card with Load folder, Load image, Clear and the count; then the list
  inside the page with native scroll, top-aligned. Rows: number, 112 x 63
  thumbnail, name, "Remove"; each row in Rulka's dark green ring (ADR 020). Go owns the list; the page draws the state
  and forwards clicks. The work window stays visible.
-->
<script lang="ts">
  import UiButton from './UiButton.svelte'
  import UiCard from './UiCard.svelte'
  import {t} from '../lib/i18n'
  import {canClear, canLoad, imageCount, thumbRendering} from '../lib/home'
  import {imageUrl, type State} from '../lib/model'

  interface Props {
    state?: State | null
    onOpenFolder?: () => void
    onOpenFile?: () => void
    onClear?: () => void
    onRemove?: (i: number) => void
  }

  let {state: st = null, onOpenFolder, onOpenFile, onClear, onRemove}: Props = $props()

  let items = $derived(st?.items ?? [])
  let idle = $derived(canLoad(st))
  let rendering = $derived(thumbRendering(st))
</script>

<div class="images" data-el="ImagesPage">
  <UiCard el="ImagesLoad" heading="PORT_IMAGES_LIST">
    <div class="row">
      <UiButton el="ImagesLoadFolder" label="PORT_HOME_LOAD_FOLDER" disabled={!idle} onclick={onOpenFolder} />
      <UiButton el="ImagesLoadImage" label="PORT_HOME_LOAD_IMAGE" disabled={!idle} onclick={onOpenFile} />
    </div>
    <div class="row">
      <UiButton el="ImagesClear" label="PORT_IMAGES_CLEAR" disabled={!canClear(st)} onclick={onClear} />
      <div class="fact">
        <span class="muted" data-i18n="PORT_HOME_IMAGE_COUNT">{$t('PORT_HOME_IMAGE_COUNT')}</span>
        <span class="count" data-el="ImagesCount">{imageCount(st)}</span>
      </div>
    </div>
  </UiCard>

  {#if items.length === 0}
    <p class="empty" data-el="ImagesEmpty" data-i18n="PORT_IMAGES_EMPTY">{$t('PORT_IMAGES_EMPTY')}</p>
  {:else}
    <ol class="list" data-el="ImageList">
      {#each items as item, i (item.id)}
        <li class="item rk-row" data-el="ImageRow" data-id={item.id}>
          <span class="num" data-el="ImageNumber">{i + 1}</span>
          <img
            class="thumb"
            data-el="ImageThumb"
            src={imageUrl(item.id)}
            alt=""
            loading="lazy"
            decoding="async"
            style:image-rendering={rendering}
          />
          <span class="name" data-el="ImageName" title={item.name}>{item.name}</span>
          <UiButton el="ImageRemove" label="PORT_IMAGES_REMOVE" onclick={() => onRemove?.(i)} />
        </li>
      {/each}
    </ol>
  {/if}
</div>

<style>
  /* Fills PanelPage; only the list scrolls, the buttons stay in view. */
  .images {
    box-sizing: border-box;
    height: 100%;
    display: flex;
    flex-direction: column;
    gap: var(--ui-gap);
    padding: var(--ui-gap);
    font-family: var(--font-ui);
    font-size: var(--ui-font);
  }

  .images > :global([data-el='ImagesLoad']) {
    flex: none;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .row > :global(.ui-button) {
    flex: 1 1 0;
  }

  .fact {
    flex: 1 1 0;
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 12px;
    min-width: 0;
  }

  .muted,
  .empty {
    color: var(--ui-muted);
  }

  .count {
    font-size: var(--ui-font-title);
  }

  .empty {
    margin: 0;
  }

  .list {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  /* Rulka's list row: commonBorder in #133b17 (ContentElementView). */
  .item {
    flex: none;
    display: grid;
    grid-template-columns: 1.8em 112px minmax(0, 1fr) auto;
    align-items: center;
    gap: 10px;
    padding: 0 4px;
  }

  .num {
    color: var(--ui-muted);
    text-align: right;
  }

  .thumb {
    display: block;
    width: 112px;
    height: 63px;
    object-fit: contain;
  }

  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
