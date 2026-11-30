<!--
  P6.2 stop-gap (ADR 017 §13.1): hosts an old Rulka-style window in a panel page.
  It keeps Rulka's `Windows` rect (x 1435, y 85, 404 x 960), so the window's own
  layout and its tests stay as they were. Positioned against the panel, not the
  scrolling page: the content list's Viewer still covers the work window.
  `flow` (P6.3, Settings page): the box sits in the page's flow instead, so
  several old windows stack and scroll; the first one still starts at x 1435, y 85.
  Goes when P6.4–P6.6 replace the last old window.
-->
<script lang="ts">
  import type {Snippet} from 'svelte'

  interface Props {
    // data-el of the box.
    el?: string
    flow?: boolean
    // Box height in reference px; Rulka's 960 when missing.
    height?: number
    children?: Snippet
  }

  let {el = 'Windows', flow = false, height, children}: Props = $props()
</script>

<div class="legacy" class:flow data-el={el} style:height={height ? `${height}px` : null}>{@render children?.()}</div>

<style>
  .legacy {
    position: absolute;
    left: var(--legacy-left);
    top: var(--legacy-top);
    width: var(--legacy-width);
    height: var(--legacy-height);
  }

  /* In the page's flow: the page box starts at the panel's y 64, like --legacy-top. */
  .legacy.flow {
    position: relative;
    left: auto;
    top: auto;
    margin: 0 0 var(--ui-gap) var(--legacy-left);
  }
</style>
