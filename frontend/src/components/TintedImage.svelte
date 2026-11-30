<!-- A Unity "simple" Image: the sprite stretched over the parent box, multiplied by `tint`. -->
<script lang="ts">
  import {isWhite, tintMatrix} from '../lib/tint'
  import {useTinted} from '../lib/tinted.svelte'

  interface Props {
    src: string
    tint?: string
    // object-fit: contain for preserve-aspect images.
    contain?: boolean
    el?: string
  }

  let {src, tint = '#ffffff', contain = false, el}: Props = $props()
  const id = $props.id()
  let plain = $derived(isWhite(tint))
  const bake = useTinted(() => ({src, tint}))
  let useFilter = $derived(!plain && !bake.url)
</script>

<img
  class="tinted"
  data-el={el}
  data-tint={tint}
  src={bake.url ?? src}
  alt=""
  style:object-fit={contain ? 'contain' : 'fill'}
  style:filter={useFilter ? `url(#tint-img-${id})` : null}
/>
{#if useFilter}
  <svg aria-hidden="true">
    <filter id="tint-img-{id}" color-interpolation-filters="sRGB">
      <feColorMatrix type="matrix" values={tintMatrix(tint)} />
    </filter>
  </svg>
{/if}

<style>
  .tinted {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }

  svg {
    position: absolute;
    width: 0;
    height: 0;
  }
</style>
