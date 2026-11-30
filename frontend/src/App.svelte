<script lang="ts">
  import Screen from './components/Screen.svelte'
  import MainWindow from './components/MainWindow.svelte'
  import ContentPanel from './components/ContentPanel.svelte'
  import CustomizationWindow from './components/CustomizationWindow.svelte'
  import ObsWindow from './components/ObsWindow.svelte'
  import Tooltip from './components/Tooltip.svelte'
  import {content, language, obs, roulette, timer, watchState, type State} from './lib/backend'
  import {language as currentLanguage} from './lib/i18n'
  import {Animator, type Frame} from './lib/animator'
  import {defaultAudio, Preview, Sound, spinSounds, type SoundId} from './lib/sound'
  import {TimerSounds} from './lib/timer'
  import {OBS_DEFAULT, type ObsStatus} from './lib/obs'

  // Raw: each state replaces the last; lib functions clone the config.
  let st = $state.raw<State | null>(null)
  let frame = $state<Frame | null>(null)
  let playing = $state<Set<string>>(new Set())
  // Created with the window; buttons use them for click sounds and previews.
  let sound: Sound | null = null
  let preview: Preview | null = null

  // OBS overlay (tab 2): Go keeps overlay.json and the server status.
  let obsStatus = $state.raw<ObsStatus>(OBS_DEFAULT)
  let obsEnabled = $state(false)
  const syncObs = () => obs.settings().then((s) => s && (obsEnabled = s.enabled))
  // The toggle flips at once; Go's answer settles it.
  function toggleObs() {
    obsEnabled = !obsEnabled
    obs.setEnabled(obsEnabled).then(syncObs)
  }

  $effect(() => {
    syncObs()
    return obs.watch((s) => (obsStatus = s))
  })

  // Stop button: Rulka's ClickSound plays on every click.
  function stop() {
    sound?.stopClick()
    roulette.stop()
  }

  $effect(() => {
    sound = new Sound(defaultAudio())
    preview = new Preview(sound, (ids) => (playing = ids))
    const anim = new Animator(spinSounds(sound, (f) => (frame = f)))
    const timerSounds = new TimerSounds()
    sound.startMusic()
    language.load()
    const off = watchState((next) => {
      st = next
      sound?.setConfig(next.config)
      anim.update(next)
      const clip = timerSounds.next(next.autoRoll)
      if (clip) sound?.common(clip)
    })
    const unlock = () => sound?.unlock()
    window.addEventListener('pointerdown', unlock)
    return () => {
      off()
      window.removeEventListener('pointerdown', unlock)
      anim.dispose()
      preview?.dispose()
      sound?.dispose()
      sound = preview = null
    }
  })
</script>

<!-- Rulka shows a loading cursor while images load (AssetsLoader.LoadingStart). -->
<main id="root" style:cursor={st?.loading ? 'progress' : null}>
  <Screen
    state={st}
    {frame}
    onCellClick={roulette.toggleCover}
    unsaved={st?.unsaved ?? false}
    onSave={roulette.saveConfig}
  >
    {#snippet window(t)}
      <!-- Windows stay mounted and are hidden, like Unity's SetActive(false). -->
      <div class="tab-window" hidden={t.window !== 'main'}>
        <MainWindow
          config={st?.config}
          cellCount={st?.layout.count ?? 0}
          onOpenFile={content.openFile}
          onOpenFolder={content.openFolder}
          onRoll={roulette.spin}
          onStop={stop}
          onRotate={roulette.rotate}
          onRegenerate={roulette.regenerate}
          onDeleteWinner={roulette.deleteWinner}
          onConfig={roulette.updateConfig}
          onCellCount={roulette.setCellCount}
          timer={st?.autoRoll}
          onTimerToggle={timer.toggle}
          onTimerStop={timer.stop}
          onTimerDirection={timer.switchDirection}
          onTimerClock={timer.setClock}
          onTimerPeriod={timer.setPeriod}
        />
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
      <div class="tab-window" hidden={t.window !== 'obs'}>
        <ObsWindow
          enabled={obsEnabled}
          status={obsStatus}
          open={t.window === 'obs'}
          onToggle={toggleObs}
          onPort={obs.setPort}
          onCopy={obs.copyUrl}
        />
      </div>
      <div class="tab-window" hidden={t.window !== 'customization'}>
        <CustomizationWindow
          config={st?.config}
          {playing}
          onConfig={roulette.updateConfig}
          onTestSound={(id: SoundId) => preview?.toggle(id)}
          language={$currentLanguage}
          onLanguage={language.set}
        />
      </div>
    {/snippet}
  </Screen>
  <Tooltip />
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
