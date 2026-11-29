<!-- Tab 0 (MainWindow). P3.4 draws the two load buttons; P3.5 adds the rest. -->
<script lang="ts">
  import GridButton from './GridButton.svelte'
  import {MAIN_LOAD_BUTTONS} from '../lib/contentList'

  interface Props {
    onOpenFile?: () => void
    onOpenFolder?: () => void
  }

  let {onOpenFile, onOpenFolder}: Props = $props()
</script>

<div class="window" data-el="MainWindow">
  <GridButton button={MAIN_LOAD_BUTTONS.file} onclick={onOpenFile} />
  <GridButton button={MAIN_LOAD_BUTTONS.folder} onclick={onOpenFolder} />
</div>

<style>
  .window {
    position: absolute;
    inset: 0;
  }
</style>
