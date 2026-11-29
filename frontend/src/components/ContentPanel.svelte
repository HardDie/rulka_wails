<!--
  Tab 1 (ContentViewerWindow): load buttons, saved lists, and the image list.
  The `Viewer` list covers the work area while this window is shown.
  Geometry and the scroll rule live in lib/contentList.ts.
  The saved-list controls (name, save, StoreWindow) are drawn but inert: no backend yet.
-->
<script lang="ts">
  import {untrack} from 'svelte'
  import GridButton from './GridButton.svelte'
  import Scrollbar from './Scrollbar.svelte'
  import Sliced from './Sliced.svelte'
  import {
    contentTop, drag, handle, LIST_NAME_CHARS, listHeight, nextScroll, rowNumber, rowTop, STORE_H, VIEW_H,
    VIEWER_BUTTONS, wheel,
  } from '../lib/contentList'
  import {imageUrl, type Entry} from '../lib/model'
  import {COMMON_BORDER, SLIDER_FILL, SLIDER_FILL_GREEN, SLIDER_SHELL, SLIDER_SHELL_GREEN} from '../lib/sprites'
  import {LIST_NAME_BORDER, ROW_BORDER, VIEWER_BORDER, VIEWER_FILL} from '../lib/theme'
  import removeIcon from '../assets/icons/remove.png'

  interface Props {
    items: Entry[]
    // Image filtering (ImageParameters.filtation): smooth or pixelated thumbnails.
    smooth?: boolean
    onOpenFile?: () => void
    onOpenFolder?: () => void
    onClear?: () => void
    onRemove?: (i: number) => void
  }

  let {items, smooth = false, onOpenFile, onOpenFolder, onClear, onRemove}: Props = $props()

  // Measured boxes (they stretch with the window height); spec sizes until measured.
  let viewMeasured = $state(0)
  let storeMeasured = $state(0)
  let viewH = $derived(viewMeasured || VIEW_H)
  let storeH = $derived(storeMeasured || STORE_H)
  let scroll = $state(0)
  let prev: number[] = []

  $effect.pre(() => {
    const ids = items.map((it) => it.id)
    scroll = nextScroll(prev, ids, untrack(() => scroll), untrack(() => viewH))
    prev = ids
  })

  let h = $derived(listHeight(items.length))
  let top = $derived(contentTop(scroll, h, viewH))
  let bar = $derived(handle(scroll, h, viewH, viewH))
</script>

<div class="window" data-el="ContentViewerWindow">
  <GridButton button={VIEWER_BUTTONS.file} onclick={onOpenFile} />
  <GridButton button={VIEWER_BUTTONS.folder} onclick={onOpenFolder} />
  <GridButton button={VIEWER_BUTTONS.clear} onclick={onClear} />

  <!-- Saved lists (SaveFile, TextFileButton rows): deferred, drawn inert. -->
  <div class="list-name" data-el="FileName">
    <Sliced sprite={COMMON_BORDER} tint={LIST_NAME_BORDER} />
    <input type="text" maxlength={LIST_NAME_CHARS} placeholder="..." spellcheck="false" />
  </div>
  <GridButton button={VIEWER_BUTTONS.save} />

  <div class="store" data-el="StoreWindow" bind:clientHeight={storeMeasured}>
    <div class="store-view" data-el="StoreWindow/View"></div>
    <Scrollbar el="StoreScrollbar" track={SLIDER_SHELL} handleSprite={SLIDER_FILL} handle={handle(0, 0, storeH, storeH)} />
  </div>

  <div class="viewer" data-el="Viewer">
    <div class="viewer-fill" data-el="Viewer/RouletterBackground" style:background={VIEWER_FILL}></div>
    <Sliced sprite={COMMON_BORDER} tint={VIEWER_BORDER} inset="0 -0.5px 0 0.5px" el="Viewer/Border" />
    <div class="editor" data-el="EditorBlock">
      <div class="content-viewer" data-el="ContentViewer">
        <Scrollbar
          track={SLIDER_FILL_GREEN}
          handleSprite={SLIDER_SHELL_GREEN}
          handle={bar}
          ondrag={(dy) => (scroll = drag(scroll, dy, h, viewH, viewH))}
        />
        <div
          class="view"
          data-el="ContentViewer/View"
          bind:clientHeight={viewMeasured}
          onwheel={(e) => (scroll = wheel(scroll, e.deltaY, h, viewH))}
        >
          <div class="content" data-el="ContentViewer/Content" style:top="{top}px" style:height="{h}px">
            {#each items as item, i (item.id)}
              <div class="row" data-el="ContentElementView" data-id={item.id} style:top="{rowTop(i)}px">
                <Sliced sprite={COMMON_BORDER} tint={ROW_BORDER} />
                <div class="num" data-el="Numeration">{rowNumber(i)}</div>
                <div class="name" data-el="ContentName">{item.name}</div>
                <img
                  class="thumb"
                  data-el="Image"
                  src={imageUrl(item.id)}
                  alt={item.name}
                  style:image-rendering={smooth ? 'auto' : 'pixelated'}
                />
                <button
                  class="remove"
                  type="button"
                  data-el="RemoveButton"
                  data-tooltip="TOOLTIP_DELETE"
                  onclick={() => onRemove?.(i)}
                >
                  <img src={removeIcon} alt="" />
                </button>
              </div>
            {/each}
          </div>
        </div>
      </div>
    </div>
  </div>
</div>

<style>
  .window {
    position: absolute;
    inset: 0;
  }

  button {
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
  }

  /* FileName: 336x64 at grid row 1; Text Area inset 10 left/right, 6 top, 7 bottom. */
  .list-name {
    position: absolute;
    left: 0;
    top: var(--button-step);
    width: 336px;
    height: var(--button-size);
  }

  .list-name input {
    position: absolute;
    left: 10px;
    right: 10px;
    top: 6px;
    bottom: 7px;
    width: auto;
    padding: 0;
    border: 0;
    outline: none;
    background: none;
    color: var(--color-text);
    font: 22px var(--font-ui);
    text-align: center;
  }

  .list-name input::placeholder {
    color: var(--color-text);
    opacity: 1;
  }

  /* StoreWindow: pos 0,-33 size 0,-206 in the window (top 136, bottom 70). */
  .store {
    position: absolute;
    left: 0;
    right: 0;
    top: 136px;
    bottom: 70px;
  }

  .store-view {
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    width: 354px;
    overflow: hidden;
  }

  .store :global([data-el='StoreScrollbar']) {
    left: 374px;
    width: 20px;
    top: 0;
    bottom: 0;
  }

  /* Viewer: centre anchors, pos -924.5,25: the WorkWindow box, whatever the window height. */
  .viewer {
    position: absolute;
    left: calc(50% - 924.5px - var(--work-width) / 2);
    top: calc(50% - 25px - var(--work-height) / 2);
    width: var(--work-width);
    height: var(--work-height);
  }

  .viewer-fill {
    position: absolute;
    inset: 10px 9.5px 10px 10.5px;
  }

  /* EditorBlock: pivot 0,0, pos 25,25, size -56,-50. */
  .editor {
    position: absolute;
    left: 25px;
    right: 31px;
    top: 25px;
    bottom: 25px;
  }

  /* ContentViewer: pos 3,0, size 76,66. */
  .content-viewer {
    position: absolute;
    left: -35px;
    right: -41px;
    top: -33px;
    bottom: -33px;
  }

  /* Scrollbar: right anchors, pos -50,0, size 20,-46. */
  .content-viewer :global([data-el='Scrollbar']) {
    right: 40px;
    width: 20px;
    top: 23px;
    bottom: 23px;
  }

  /* View: pos -19.14,0, size -98.89,-46; masks the rows. */
  .view {
    position: absolute;
    left: 30.305px;
    right: 68.585px;
    top: 23px;
    bottom: 23px;
    overflow: hidden;
  }

  /* Content: rows of 1020, centred (UpperCenter, no width control). */
  .content {
    position: absolute;
    left: calc(50% - 510px);
    width: 1020px;
  }

  .row {
    position: absolute;
    left: 0;
    width: 1020px;
    height: 120px;
  }

  .num,
  .name {
    position: absolute;
    top: 15px;
    height: 90px;
    display: flex;
    align-items: center;
    justify-content: center;
    text-align: center;
    color: var(--color-text);
  }

  /* Numeration: pos 76.93, size 121.86. */
  .num {
    left: 16px;
    width: 121.86px;
    font-size: 30px;
  }

  /* ContentName: pos 410.44, size 532.14. ContentType is disabled in the prefab. */
  .name {
    left: 144.37px;
    width: 532.14px;
    font-size: 20px;
    overflow-wrap: anywhere;
  }

  /* Image: right anchor, pos -214.7, 250x90, preserve aspect. */
  .thumb {
    position: absolute;
    left: 680.3px;
    top: 15px;
    width: 250px;
    height: 90px;
    object-fit: contain;
  }

  /* RemoveButton: right anchor and pivot, pos -15,0, 40x40. */
  .remove {
    position: absolute;
    right: 15px;
    top: 40px;
    width: 40px;
    height: 40px;
  }

  .remove img {
    display: block;
    width: 100%;
    height: 100%;
  }
</style>
