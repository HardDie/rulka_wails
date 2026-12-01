<script lang="ts">
  import Screen from './components/Screen.svelte'
  import HomePage from './components/HomePage.svelte'
  import ImagesPage from './components/ImagesPage.svelte'
  import SettingsPage from './components/SettingsPage.svelte'
  import SaveBar from './components/SaveBar.svelte'
  import LeaveDialog from './components/LeaveDialog.svelte'
  import ObsWindow from './components/ObsWindow.svelte'
  import Tooltip from './components/Tooltip.svelte'
  import LegacyWindow from './components/LegacyWindow.svelte'
  import {content, obs, roulette, settings, timer, watchState, type State} from './lib/backend'
  import {setLanguage} from './lib/i18n'
  import {Animator, type Frame} from './lib/animator'
  import {defaultAudio, Sound, spinSounds} from './lib/sound'
  import {TimerSounds} from './lib/timer'
  import {OBS_DEFAULT, type ObsStatus} from './lib/obs'
  import {START_PAGE, type PageId} from './lib/nav'
  import {asksOnLeave, canSave, draftOf, formOf, isDirty, validate, withOverlay, type Draft, type Form} from './lib/form'

  // Raw: each state replaces the last; lib functions clone the config.
  let st = $state.raw<State | null>(null)
  let frame = $state<Frame | null>(null)
  // Created with the window; Stop uses it for the click sound.
  let sound: Sound | null = null

  // Settings form (ADR 017 §7.4): base is the last form from Go, draft is
  // what Settings and OBS edit. State events never touch the draft.
  let base = $state.raw<Form | null>(null)
  let draft = $state.raw<Draft | null>(null)
  let saving = $state(false)
  let saveError = $state('')
  let dirty = $derived(isDirty(base, draft))
  let errors = $derived(validate(draft))

  function loaded(f: Form) {
    base = f
    draft = draftOf(f)
    setLanguage(f.language)
  }

  // Save changes: one call; on success base and draft become Go's form.
  async function save(): Promise<boolean> {
    if (!draft || !canSave(base, draft, saving)) return false
    saving = true
    try {
      loaded(await settings.save(formOf(draft)))
      saveError = ''
      return true
    } catch (e) {
      saveError = e instanceof Error ? e.message : String(e)
      return false
    } finally {
      saving = false
    }
  }

  // Navigation: leaving Settings or OBS with a dirty draft asks first.
  let page = $state<PageId>(START_PAGE)
  let leaving = $state<PageId | null>(null)
  function navigate(next: PageId) {
    if (next === page) return
    if (asksOnLeave(page, next, dirty)) leaving = next
    else page = next
  }
  function go() {
    if (leaving) page = leaving
    leaving = null
    saveError = ''
  }
  async function leaveSave() {
    if (!dirty) return go()
    if (await save()) go()
  }
  function leaveDiscard() {
    if (base) draft = draftOf(base)
    go()
  }

  // OBS overlay (OBS page): Go keeps the server status.
  let obsStatus = $state.raw<ObsStatus>(OBS_DEFAULT)
  $effect(() => obs.watch((s) => (obsStatus = s)))

  // Stop button: Rulka's ClickSound plays on every click.
  function stop() {
    sound?.stopClick()
    roulette.stop()
  }

  $effect(() => {
    sound = new Sound(defaultAudio())
    const anim = new Animator(spinSounds(sound, (f) => (frame = f)))
    const timerSounds = new TimerSounds()
    sound.startMusic()
    settings.get().then((f) => f && loaded(f))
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
      sound?.dispose()
      sound = null
    }
  })
</script>

<!-- Rulka shows a loading cursor while images load (AssetsLoader.LoadingStart). -->
<main id="root" style:cursor={st?.loading ? 'progress' : null}>
  <Screen {page} onNavigate={navigate} state={st} {frame} onCellClick={roulette.toggleCover}>
    {#snippet panel(p)}
      {#if p === 'home'}
        <HomePage
          state={st}
          onOpenFolder={content.openFolder}
          onOpenFile={content.openFile}
          onRoll={roulette.spin}
          onStop={stop}
          onDeleteWinner={roulette.deleteWinner}
          onShuffle={roulette.regenerate}
          onTimerToggle={timer.toggle}
          onTimerStop={timer.stop}
          onTimerDirection={timer.switchDirection}
          onTimerClock={timer.setClock}
          onTimerPeriod={timer.setPeriod}
        />
      {:else if p === 'images'}
        <ImagesPage
          state={st}
          onOpenFolder={content.openFolder}
          onOpenFile={content.openFile}
          onClear={content.clear}
          onRemove={content.remove}
        />
      {:else if p === 'settings'}
        <SettingsPage {draft} {errors} onchange={(d) => (draft = d)} />
        {@render saveBar()}
      {:else if p === 'obs'}
        <!-- P6.6 stop-gap (ADR 017 §13.1): the old window, its toggle and port in the draft. -->
        <div class="fill">
          <LegacyWindow>
            <ObsWindow
              enabled={draft?.overlay.enabled ?? false}
              port={draft?.overlay.port}
              status={obsStatus}
              onToggle={() => draft && (draft = withOverlay(draft, {enabled: !draft.overlay.enabled}))}
              onPort={(port) => draft && (draft = withOverlay(draft, {port}))}
              onCopy={obs.copyUrl}
            />
          </LegacyWindow>
          {@render saveBar()}
        </div>
      {/if}
    {/snippet}
    {#snippet dialog()}
      {#if leaving}
        <LeaveDialog {saving} error={saveError} onSave={leaveSave} onDiscard={leaveDiscard} onStay={() => (leaving = null)} />
      {/if}
    {/snippet}
  </Screen>
  <Tooltip />
</main>

{#snippet saveBar()}
  <SaveBar {dirty} valid={Object.keys(errors).length === 0} {saving} error={leaving ? '' : saveError} onSave={save} />
{/snippet}

<style>
  /* The OBS page: the old window is placed against the panel; the bar sits at the bottom. */
  .fill {
    min-height: 100%;
    display: flex;
    flex-direction: column;
  }
</style>
