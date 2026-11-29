<script lang="ts">
  import Screen from './components/Screen.svelte'
  import RouletteStrip from './components/RouletteStrip.svelte'
  import MainWindow from './components/MainWindow.svelte'
  import ContentPanel from './components/ContentPanel.svelte'
  import {content, watchState, type State} from './lib/backend'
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

<!-- Rulka shows a loading cursor while images load (AssetsLoader.LoadingStart). -->
<main id="root" style:cursor={st?.loading ? 'progress' : null}>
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
    {#snippet window(t)}
      <!-- Windows stay mounted and are hidden, like Unity's SetActive(false). -->
      <div class="tab-window" hidden={t.window !== 'main'}>
        <MainWindow onOpenFile={content.openFile} onOpenFolder={content.openFolder} />
      </div>
      <div class="tab-window" hidden={t.window !== 'content'}>
        <ContentPanel
          items={st?.items ?? []}
          smooth={st?.config.imageParameters.filtation ?? false}
          onOpenFile={content.openFile}
          onOpenFolder={content.openFolder}
          onClear={content.clear}
          onRemove={content.remove}
        />
      </div>
    {/snippet}
  </Screen>
</main>

<style>
  .tab-window {
    position: absolute;
    inset: 0;
  }

  .tab-window[hidden] {
    display: none;
  }
</style>
