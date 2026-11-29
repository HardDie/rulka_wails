<!-- A Unity vertical Scrollbar: sliced track, sliced handle. The parent places it.
     `ondrag` gets the handle move in reference px; missing: not draggable. -->
<script lang="ts">
  import Sliced from './Sliced.svelte'
  import type {Handle} from '../lib/contentList'
  import type {SlicedSprite} from '../lib/sprites'

  interface Props {
    track: SlicedSprite
    handleSprite: SlicedSprite
    handle: Handle
    ondrag?: (dy: number) => void
    el?: string
  }

  let {track, handleSprite, handle, ondrag, el = 'Scrollbar'}: Props = $props()
  let bar: HTMLDivElement

  function start(e: PointerEvent) {
    if (!ondrag) return
    const target = e.currentTarget as HTMLElement
    target.setPointerCapture?.(e.pointerId)
    // The canvas is scaled: screen px per reference px.
    const k = bar.getBoundingClientRect().height / (bar.offsetHeight || 1) || 1
    let y = e.clientY
    const move = (m: PointerEvent) => {
      ondrag?.((m.clientY - y) / k)
      y = m.clientY
    }
    const end = () => {
      target.removeEventListener('pointermove', move)
      target.removeEventListener('pointerup', end)
    }
    target.addEventListener('pointermove', move)
    target.addEventListener('pointerup', end)
  }
</script>

<div class="bar" data-el={el} bind:this={bar}>
  <Sliced sprite={track} />
  <div
    class="handle"
    data-el="{el}/Handle"
    style:top="{handle.top}px"
    style:height="{handle.height}px"
    onpointerdown={start}
    role="presentation"
  >
    <Sliced sprite={handleSprite} />
  </div>
</div>

<style>
  .bar {
    position: absolute;
  }

  .handle {
    position: absolute;
    left: 0;
    right: 0;
    touch-action: none;
  }
</style>
