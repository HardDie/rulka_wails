<!--
  The Switch style's frame (ADR 026): a handheld console around the strip.
  A blue controller on the left, a red one on the right, a black bezel and
  the screen between them. Plain shapes only; it fills the work window
  inside SWITCH.margin. The strip draws over the screen, cut at its edge.
-->
<script lang="ts">
  import {SWITCH} from '../lib/theme'

  // Reference px, as the work window: height minus the band on both sides.
  const W = SWITCH.rail
  const H = 1040 - 2 * SWITCH.margin
  const R = 74
  const X = W / 2
  // Outer corners round, inner edge straight.
  const shape = `M${W} 0H${R}A${R} ${R} 0 0 0 0 ${R}V${H - R}A${R} ${R} 0 0 0 ${R} ${H}H${W}Z`
  const pads = [[0, -27], [27, 0], [0, 27], [-27, 0]]
  // Mirrored heights: each stick is level with the other side's buttons.
  const sides = [
    {id: 'left', color: SWITCH.left, stick: 250, buttons: 480},
    {id: 'right', color: SWITCH.right, stick: 480, buttons: 250},
  ]
</script>

<div class="console" data-el="SwitchFrame" style:inset="{SWITCH.margin}px">
  <div class="body" style:background={SWITCH.bezel} style:left="{W}px" style:right="{W}px"></div>
  <div
    class="screen"
    style:background={SWITCH.background}
    style:inset="{SWITCH.line}px {W + SWITCH.line}px"
  ></div>
  {#each sides as s (s.id)}
    <svg class={s.id} width={W} height={H} viewBox="0 0 {W} {H}" aria-hidden="true">
      <path d={shape} fill={s.color} transform={s.id === 'right' ? `translate(${W} 0) scale(-1 1)` : undefined} />
      <!-- Seam to the bezel. -->
      <rect x={s.id === 'left' ? W - 5 : 0} y="0" width="5" height={H} fill="#000" opacity="0.22" />
      <g fill={SWITCH.bezel}>
        <rect x={X - 11} y="118" width="22" height="6" rx="1" />
        {#if s.id === 'right'}<rect x={X - 3} y="110" width="6" height="22" rx="1" />{/if}
        <circle cx={X} cy={s.stick} r="33" />
        {#each pads as [dx, dy]}<circle cx={X + dx} cy={s.buttons + dy} r="11.5" />{/each}
      </g>
      <circle cx={X} cy={s.stick} r="23" fill={SWITCH.background} stroke="#444" stroke-width="3" />
    </svg>
  {/each}
</div>

<style>
  .console,
  .body,
  .screen,
  svg {
    position: absolute;
  }

  .body {
    top: 0;
    bottom: 0;
  }

  .screen {
    border-radius: 10px;
  }

  svg {
    top: 0;
    display: block;
  }

  .left {
    left: 0;
  }

  .right {
    right: 0;
  }
</style>
