<!-- A Unity "sliced" Image: 9-slice sprite stretched over the box, multiplied by `tint`.
     It fills the parent box; the parent places it. -->
<script lang="ts">
  import {borderWidthCss, sliceCss, type SlicedSprite} from '../lib/sprites'
  import {isWhite, tintMatrix} from '../lib/tint'

  interface Props {
    sprite: SlicedSprite
    tint?: string
    // CSS inset inside the parent box; Unity stretch anchors with sizeDelta.
    inset?: string
    el?: string
  }

  let {sprite, tint = '#ffffff', inset = '0', el}: Props = $props()
  const id = $props.id()
  let plain = $derived(isWhite(tint))
</script>

<div
  class="sliced"
  data-el={el}
  style:inset={inset}
  style:border-image-source="url({sprite.src})"
  style:border-image-slice="{sliceCss(sprite.slice)} fill"
  style:border-width={borderWidthCss(sprite.slice)}
  style:filter={plain ? null : `url(#tint-${id})`}
>
  {#if !plain}
    <svg aria-hidden="true">
      <filter id="tint-{id}" color-interpolation-filters="sRGB">
        <feColorMatrix type="matrix" values={tintMatrix(tint)} />
      </filter>
    </svg>
  {/if}
</div>

<style>
  .sliced {
    position: absolute;
    box-sizing: border-box;
    border-style: solid;
    image-rendering: pixelated;
    pointer-events: none;
  }

  svg {
    position: absolute;
    width: 0;
    height: 0;
  }
</style>
