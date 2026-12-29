<!--
  The OBS Browser Source page (ADR 015 §13–17): the work window only,
  widened to the viewport's aspect (ADR 025) or scaled by `?scale=`,
  centred, view only.
  State comes from `GET /events`; the animator runs on the skew-corrected
  server clock. Sounds as in the app window; `?sound=0` mutes.
-->
<script lang="ts">
  import WorkWindow from './components/WorkWindow.svelte'
  import {Animator, type Events, type Frame} from './lib/animator'
  import {defaultAudio, Sound, spinSounds, type AudioBackend} from './lib/sound'
  import {followStream, pageScale, pageWidth, placeWindow, Skew, soundOn, widen, type StreamOptions} from './lib/overlay'
  import type {State} from './lib/model'

  interface Props {
    // location.search: `?scale=`, `?sound=`.
    search?: string
    // Stream URL and options; tests replace them.
    url?: string
    stream?: StreamOptions
    audio?: () => AudioBackend
  }

  let {search = '', url = '/events', stream, audio = defaultAudio}: Props = $props()

  let st = $state.raw<State | null>(null)
  let frame = $state<Frame | null>(null)
  let innerWidth = $state(0)
  let innerHeight = $state(0)
  let scale = $derived(pageScale(search, innerWidth, innerHeight))
  let width = $derived(pageWidth(search, innerWidth, innerHeight))
  let at = $derived(placeWindow(innerWidth, innerHeight, scale, width))
  let shown = $derived(st && widen(st, width))

  $effect(() => {
    const warn = (m: string) => console.warn(m)
    pageScale(search, 0, 0, warn)
    const skew = new Skew()
    const sound = soundOn(search) ? new Sound(audio()) : null
    const draw = (f: Frame) => (frame = f)
    const events: Events = sound ? spinSounds(sound, draw) : {frame: draw}
    const anim = new Animator(events, skew.clock())
    sound?.startMusic()
    const close = followStream(url, {
      at: (t) => skew.add(t),
      state: (next) => {
        st = next
        sound?.setConfig(next.config)
        anim.update(next)
      },
    }, stream)
    // A plain browser tab may block audio until a gesture; it changes no state.
    const unlock = () => sound?.unlock()
    window.addEventListener('pointerdown', unlock)
    return () => {
      close()
      window.removeEventListener('pointerdown', unlock)
      anim.dispose()
      sound?.dispose()
    }
  })
</script>

<svelte:window bind:innerWidth bind:innerHeight />

<div class="viewport" data-el="Overlay">
  <div
    class="place"
    data-el="OverlayWindow"
    style:left="{at.x}px"
    style:top="{at.y}px"
    style:transform="scale({scale})"
  >
    <WorkWindow state={shown} {frame} {width} />
  </div>
</div>

<style>
  .viewport {
    position: fixed;
    inset: 0;
    overflow: hidden;
    background: var(--color-bg);
  }

  .place {
    position: absolute;
    transform-origin: 0 0;
  }
</style>
