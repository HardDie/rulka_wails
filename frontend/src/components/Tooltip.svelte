<!--
  Rulka's TooltipManager: one tooltip body for the whole window.
  It shows while left ALT is held and the pointer is over an element with
  `data-tooltip` (i18n key) or `data-tooltip-text`. Like Rulka, it is placed
  when the pointer enters the element or ALT goes down, and does not follow
  the pointer. Rules and sizes: lib/tooltip.ts.
-->
<script lang="ts">
  import Sliced from './Sliced.svelte'
  import {t} from '../lib/i18n'
  import {COMMON_BORDER} from '../lib/sprites'
  import {TOOLTIP, isTooltipKey, tooltipBox, tooltipTarget, tooltipText, type Point} from '../lib/tooltip'

  let held = $state(false)
  let target = $state<HTMLElement | null>(null)
  // Bumped when the target's tooltip attributes change (EnumSwitcher.UpdateUI).
  let rev = $state(0)
  let anchor = $state<Point>({x: 0, y: 0})
  let w = $state(0)
  let h = $state(0)
  let screenWidth = $state(window.innerWidth)
  let mouse: Point = {x: 0, y: 0}

  let label = $derived.by(() => {
    void rev
    return tooltipText(target, $t)
  })
  let box = $derived(tooltipBox(anchor, {w, h}, screenWidth))
  let shown = $derived(held && label !== '')

  $effect(() => {
    const move = (e: PointerEvent) => (mouse = {x: e.clientX, y: e.clientY})
    const over = (e: PointerEvent) => {
      move(e)
      const next = tooltipTarget(e.target)
      if (next !== target) {
        target = next
        anchor = mouse
      }
    }
    const out = (e: PointerEvent) => {
      if (!e.relatedTarget) target = null
    }
    const down = (e: KeyboardEvent) => {
      if (!isTooltipKey(e)) return
      e.preventDefault()
      if (!e.repeat) {
        held = true
        anchor = mouse
      }
    }
    const up = (e: KeyboardEvent) => {
      if (isTooltipKey(e)) held = false
    }
    const blur = () => (held = false)
    const resize = () => (screenWidth = window.innerWidth)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerover', over)
    window.addEventListener('pointerout', out)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    window.addEventListener('resize', resize)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerover', over)
      window.removeEventListener('pointerout', out)
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
      window.removeEventListener('resize', resize)
    }
  })

  // A switcher changes its tooltip key while hovered: show the new text.
  $effect(() => {
    const el = target
    if (!el) return
    const obs = new MutationObserver(() => {
      rev++
      anchor = mouse
    })
    obs.observe(el, {attributes: true, attributeFilter: ['data-tooltip', 'data-tooltip-text']})
    return () => obs.disconnect()
  })
</script>

<div
  class="body"
  data-el="TooltipBody"
  data-shown={shown}
  aria-hidden={!shown}
  style:left="{box.left}px"
  style:top="{box.top}px"
  style:transform="scale({box.scale})"
  style:opacity={shown ? 1 : 0}
  style:max-width="{TOOLTIP.maxWidth}px"
  style:padding="{TOOLTIP.padY / 2}px {TOOLTIP.padX / 2}px"
  bind:offsetWidth={w}
  bind:offsetHeight={h}
>
  <div class="background" data-el="TooltipBackground"></div>
  <Sliced sprite={COMMON_BORDER} el="TooltipBorder" />
  <div class="text" data-el="TooltipText" role="tooltip">{label}</div>
</div>

<style>
  /* TooltipBody: pivot top-left, sized to the text; CanvasGroup alpha 0/1. */
  .body {
    position: fixed;
    z-index: 1000;
    box-sizing: border-box;
    width: max-content;
    transform-origin: 0 0;
    pointer-events: none;
  }

  /* TooltipBackground: #525252, 4 px inside the border. */
  .background {
    position: absolute;
    inset: 4px;
    background: #525252;
  }

  /* TooltipText: Tahoma 26, white, centred. */
  .text {
    position: relative;
    font-family: var(--font-ui);
    font-size: var(--font-size-label);
    color: var(--color-text);
    text-align: center;
    white-space: pre-wrap;
  }
</style>
