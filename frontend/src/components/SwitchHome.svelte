<!--
  Home-screen parts of the Switch style (ADR 026), over the console's screen:
  clock, title of the selected game, round icons, bottom bar. Decoration
  only: nothing here takes clicks. Icons are drawn for the port.
-->
<script lang="ts">
  import {t} from '../lib/i18n'
  import {SWITCH} from '../lib/theme'

  interface Props {
    // Name shown over the centre cover; '' hides it.
    title?: string
  }

  let {title = ''}: Props = $props()

  const time = () => {
    const d = new Date()
    return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`
  }
  let clock = $state(time())
  $effect(() => {
    const id = setInterval(() => (clock = time()), 5000)
    return () => clearInterval(id)
  })

  // The console's confirm button: a symbol, the same in every language.
  const BUTTON = 'A'

  // Line icons on a 24 px grid.
  const icons = [
    {id: 'news', color: '#5fd13c', d: 'M4 5h16v11H12l-4 4v-4H4zM8 9h8M8 12.5h5'},
    {id: 'shop', color: '#ff8a1f', d: 'M5 8h14l1 12H4zM9 10.500V7a3 3 0 0 1 6 0v3.500'},
    {id: 'album', color: '#3f9dff', d: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.500 8.500v.01'},
    {id: 'pads', color: '#d8d8d8', d: 'M10 4H8a4 4 0 0 0-4 4v8a4 4 0 0 0 4 4h2zM14 4h2a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4h-2zM7 9v.01M17 15v.01'},
    {id: 'settings', color: '#d8d8d8', d: 'M12 6a6 6 0 1 0 0 12a6 6 0 0 0 0-12M12 10.500a1.500 1.500 0 1 0 0 3a1.500 1.500 0 0 0 0-3M12 3.500V6M12 18v2.500M3.500 12H6M18 12h2.500M6 6l1.800 1.800M16.200 16.200L18 18M18 6l-1.800 1.800M7.800 16.200L6 18'},
    {id: 'power', color: '#d8d8d8', d: 'M12 4v8M7.500 6.500a7.500 7.500 0 1 0 9 0'},
  ]
</script>

<div class="home" data-el="SwitchHome" aria-hidden="true">
  <div class="status">
    <span>{clock}</span>
    <svg width="34" height="28" viewBox="0 0 34 28" fill="none" stroke="#fff" stroke-width="3.500" stroke-linecap="round">
      <path d="M3 10a20 20 0 0 1 28 0M9 16.500a11.500 11.500 0 0 1 16 0" /><circle cx="17" cy="23" r="2" fill="#fff" stroke-width="1.500" />
    </svg>
    <svg width="46" height="24" viewBox="0 0 46 24" fill="#fff">
      <rect x="1.500" y="1.500" width="37" height="21" rx="4" fill="none" stroke="#fff" stroke-width="3" /><rect x="6" y="6" width="28" height="12" /><rect x="41" y="8" width="4" height="8" rx="1" />
    </svg>
  </div>

  <div class="title" data-el="SwitchTitle" class:shown={!!title} style:color={SWITCH.accent}>
    <!-- Game card: a cut corner and the insert mark. -->
    <svg width="29" height="35" viewBox="0 0 29 35">
      <path fill="currentColor" fill-rule="evenodd" d="M3 0H26a3 3 0 0 1 3 3V32a3 3 0 0 1-3 3H7L0 28V3a3 3 0 0 1 3-3zM8.500 22.500h12l-6 6.500z" />
    </svg>
    <span>{title}</span>
  </div>

  <div class="icons" data-el="SwitchIcons">
    {#each icons as i (i.id)}
      <span><svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke={i.color} stroke-width={i.id === 'settings' ? 2.6 : 2}
        stroke-linecap="round" stroke-linejoin="round"><path d={i.d} /></svg></span>
    {/each}
  </div>

  <div class="bar">
    <svg width="64" height="30" viewBox="0 0 64 30" fill="none" stroke="#fff" stroke-width="3">
      <rect x="1.500" y="1.500" width="61" height="27" rx="7" /><path d="M14 2v26M50 2v26" /><circle cx="8" cy="10" r="1.500" /><circle cx="56" cy="19" r="1.500" />
    </svg>
    <span class="hint"><b>{BUTTON}</b>{$t('PORT_STYLE_HOME_OK')}</span>
  </div>
</div>

<style>
  .home {
    position: absolute;
    inset: 0;
    color: #fff;
    font-family: var(--font-ui);
    font-size: 28px;
    pointer-events: none;
  }

  .status {
    position: absolute;
    top: 26px;
    right: 44px;
    display: flex;
    align-items: center;
    gap: 18px;
  }

  .title {
    position: absolute;
    top: 76px;
    left: 200px;
    right: 200px;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 14px;
    font-size: 34px;
    line-height: 44px;
    opacity: 0;
  }

  .title svg {
    flex: none;
  }

  .title span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .title.shown {
    opacity: 1;
    transition: opacity 0.25s ease-out;
  }

  .icons {
    position: absolute;
    left: 0;
    right: 0;
    top: 780px;
    display: flex;
    justify-content: center;
    gap: 24px;
  }

  .icons span {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 68px;
    height: 68px;
    border-radius: 50%;
    background: #505050;
  }

  .bar {
    position: absolute;
    left: 28px;
    right: 28px;
    bottom: 0;
    height: 74px;
    box-sizing: border-box;
    padding: 0 26px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    border-top: 2px solid #b8b8b8;
  }

  .hint {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .hint b {
    width: 34px;
    height: 34px;
    border-radius: 50%;
    background: #fff;
    color: #2d2d2d;
    font-size: 24px;
    line-height: 34px;
    text-align: center;
  }
</style>
