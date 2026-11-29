<script lang="ts">
  import Screen from './components/Screen.svelte'
  import RouletteStrip from './components/RouletteStrip.svelte'
  import {watchState, type State} from './lib/backend'

  let st = $state<State | null>(null)

  $effect(() => watchState((next) => (st = next)))
</script>

<main id="root">
  <Screen>
    {#snippet cells()}
      {#if st}
        <!-- At rest; the animator (P3.3) will drive the offset while spinning. -->
        <RouletteStrip state={st} offset={st.strip.offset} />
      {/if}
    {/snippet}
  </Screen>
</main>
