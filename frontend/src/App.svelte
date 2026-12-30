<script lang="ts">
  import Screen from './components/Screen.svelte'
  import HomePage from './components/HomePage.svelte'
  import ImagesPage from './components/ImagesPage.svelte'
  import SettingsPage from './components/SettingsPage.svelte'
  import StylePage from './components/StylePage.svelte'
  import SaveBar from './components/SaveBar.svelte'
  import ObsPage from './components/ObsPage.svelte'
  import Tooltip from './components/Tooltip.svelte'
  import {content, obs, roulette, settings, update, watchState, type State} from './lib/backend'
  import {setLanguage} from './lib/i18n'
  import {Animator, type Frame} from './lib/animator'
  import {defaultAudio, Sound, spinSounds} from './lib/sound'
  import {OBS_DEFAULT, type ObsStatus} from './lib/obs'
  import {UPDATE_DEFAULT, type UpdateAction, type UpdateStatus} from './lib/update'
  import {START_PAGE, type PageId} from './lib/nav'
  import {canSave, draftOf, formOf, isDirty, resetsOnLeave, validate, type Draft, type Form} from './lib/form'
  import {live} from './lib/live'

  // Raw: each state replaces the last; lib functions clone the config.
  let st = $state.raw<State | null>(null)
  let frame = $state<Frame | null>(null)
  // Created with the window; Stop uses it for the click sound.
  let sound: Sound | null = null

  // Settings form (ADR 017 §7.4): base is the saved form from Go, draft is
  // what Settings, Style and OBS edit. State events never touch the draft.
  let base = $state.raw<Form | null>(null)
  let draft = $state.raw<Draft | null>(null)
  let saving = $state(false)
  let saveError = $state('')
  let dirty = $derived(isDirty(base, draft))
  let errors = $derived(validate(draft))
  // Preview, Discard and Save reach Go in order (ADR 024).
  const goSettings = live(settings)

  function loaded(f: Form) {
    base = f
    draft = draftOf(f)
  }

  // Live preview (ADR 024): a valid draft applies at once, unsaved;
  // the UI language follows the draft too.
  $effect(() => {
    if (!draft) return
    setLanguage(draft.language)
    if (Object.keys(errors).length === 0) goSettings.preview(formOf(draft).config)
  })

  // Save changes: one call; on success base and draft become Go's form.
  async function save(): Promise<boolean> {
    if (!draft || !canSave(base, draft, saving)) return false
    saving = true
    try {
      loaded(await goSettings.save(formOf(draft)))
      saveError = ''
      return true
    } catch (e) {
      saveError = e instanceof Error ? e.message : String(e)
      return false
    } finally {
      saving = false
    }
  }

  // Navigation: leaving Settings, Style or OBS without Save drops the edits;
  // Go applies the saved config again (ADR 024).
  let page = $state<PageId>(START_PAGE)
  function navigate(next: PageId) {
    if (next === page) return
    if (resetsOnLeave(page, next, dirty) && base) {
      draft = draftOf(base)
      void goSettings.discard()
    }
    saveError = ''
    page = next
  }

  // OBS overlay (OBS page): Go keeps the server status.
  let obsStatus = $state.raw<ObsStatus>(OBS_DEFAULT)
  $effect(() => obs.watch((s) => (obsStatus = s)))

  // Self-update (Home, P8.5): Go keeps the status.
  let updateStatus = $state.raw<UpdateStatus>(UPDATE_DEFAULT)
  let appVersion = $state('')
  $effect(() => update.watch((s) => (updateStatus = s)))
  $effect(() => {
    update.version().then((v) => (appVersion = v))
  })
  const updateAction = (a: UpdateAction) => update[a]()

  // Stop button: Rulka's ClickSound plays on every click.
  function stop() {
    sound?.stopClick()
    roulette.stop()
  }

  $effect(() => {
    sound = new Sound(defaultAudio())
    const anim = new Animator(spinSounds(sound, (f) => (frame = f)))
    sound.startMusic()
    settings.get().then((f) => f && loaded(f))
    const off = watchState((next) => {
      st = next
      sound?.setConfig(next.config)
      anim.update(next)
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
          onRoll={roulette.spin}
          onStop={stop}
          onDeleteWinner={roulette.deleteWinner}
          onShuffle={roulette.regenerate}
          version={appVersion}
          update={updateStatus}
          onUpdate={updateAction}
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
        <div class="form">
          <div class="scroll" data-el="FormScroll">
            <SettingsPage {draft} {errors} onchange={(d) => (draft = d)} onpicksound={settings.pickSound} />
          </div>
          {@render saveBar()}
        </div>
      {:else if p === 'style'}
        <div class="form">
          <div class="scroll" data-el="FormScroll">
            <StylePage {draft} onchange={(d) => (draft = d)} />
          </div>
          {@render saveBar()}
        </div>
      {:else if p === 'obs'}
        <div class="form">
          <div class="scroll" data-el="FormScroll">
            <ObsPage {draft} {errors} onchange={(d) => (draft = d)} status={obsStatus} onCopy={obs.copyUrl} />
          </div>
          {@render saveBar()}
        </div>
      {/if}
    {/snippet}
  </Screen>
  <Tooltip />
</main>

{#snippet saveBar()}
  <SaveBar {dirty} valid={Object.keys(errors).length === 0} {saving} error={saveError} onSave={save} />
{/snippet}

<style>
  /* Settings and OBS: the form scrolls above a fixed Save bar (ADR 017 §7.5).
     No position: sticky: WebKit misplaces it under the canvas scale (ADR 008). */
  .form {
    height: 100%;
    display: flex;
    flex-direction: column;
  }

  /* Inside the panel frame's ring, so the scrollbar shows (ADR 020). */
  .scroll {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    margin: 0 var(--rk-ring);
  }
</style>
