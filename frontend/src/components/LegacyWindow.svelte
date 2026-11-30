<!--
  P6.2 stop-gap (ADR 017 §13.1): hosts an old Rulka-style window in a panel page.
  It keeps Rulka's `Windows` rect (x 1435, y 85, 404 x 960), so the window's own
  layout and its tests stay as they were. Positioned against the panel, not the
  scrolling page: the content list's Viewer still covers the work window.
  Goes when P6.3–P6.6 replace the last old window.
-->
<script lang="ts">
  import type {Snippet} from 'svelte'

  let {children}: {children?: Snippet} = $props()
</script>

<div class="legacy" data-el="Windows">{@render children?.()}</div>

<style>
  .legacy {
    position: absolute;
    left: var(--legacy-left);
    top: var(--legacy-top);
    width: var(--legacy-width);
    height: var(--legacy-height);
  }
</style>
