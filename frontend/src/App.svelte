<script lang="ts">
  import Screen from './components/Screen.svelte'
  import RouletteStrip from './components/RouletteStrip.svelte'
  import {watchState, type State} from './lib/backend'
  import {Animator, type Frame} from './lib/animator'
  import {Sound, spinSounds, webAudio} from './lib/sound'

  let st = $state<State | null>(null)
  let frame = $state<Frame | null>(null)

  $effect(() => {
    const sound = new Sound(webAudio)
    const anim = new Animator(spinSounds(sound, (f) => (frame = f)))
    sound.startMusic()
    const off = watchState((next) => {
      st = next
      sound.setConfig(next.config)
      anim.update(next)
    })
    const unlock = () => sound.unlock()
    window.addEventListener('pointerdown', unlock)
    return () => {
      off()
      window.removeEventListener('pointerdown', unlock)
      anim.dispose()
      sound.dispose()
    }
  })
</script>

<main id="root">
  <Screen>
    {#snippet cells()}
      {#if st}
        <RouletteStrip
          state={st}
          offset={frame?.offset ?? st.strip.offset}
          swing={frame?.swing ?? 0}
          covers={frame?.covers}
        />
      {/if}
    {/snippet}
  </Screen>
</main>
