<!-- A 64x64 icon button on the 68 px window grid (Unity Button + simple Image).
     `onclick` missing: the button is drawn but does nothing (inert). -->
<script lang="ts">
  import {gridBox, type GridButton} from '../lib/contentList'

  interface Props {
    button: GridButton
    onclick?: () => void
  }

  let {button, onclick}: Props = $props()
  let box = $derived(gridBox(button))
</script>

<button
  class="grid-button"
  type="button"
  data-el={button.el}
  data-tooltip={button.tooltip}
  data-inert={onclick ? null : ''}
  style:left="{box.left}px"
  style:top="{box.top}px"
  onclick={() => onclick?.()}
>
  <img src={button.icon} alt="" />
</button>

<style>
  .grid-button {
    position: absolute;
    width: var(--button-size);
    height: var(--button-size);
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
  }

  img {
    display: block;
    width: 100%;
    height: 100%;
  }
</style>
