<!-- A field of the plain panel style (ADR 017 §4): label, control, hint below. -->
<script lang="ts">
  import type {Snippet} from 'svelte'
  import {t} from '../lib/i18n'

  interface Props {
    el: string
    // i18n keys of the label and the hint.
    label: string
    hint?: string
    children?: Snippet
  }

  let {el, label, hint, children}: Props = $props()
</script>

<div class="field" data-el={el} role="group" aria-labelledby="{el}-label">
  <div class="label" id="{el}-label" data-i18n={label}>{$t(label)}</div>
  {@render children?.()}
  {#if hint}
    <div class="hint" data-el="{el}/Hint" data-i18n={hint}>{$t(hint)}</div>
  {/if}
</div>

<style>
  .field {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .label {
    font-size: var(--ui-font);
  }

  .hint {
    color: var(--ui-muted);
    font-size: var(--ui-font-small);
    line-height: 1.2;
  }
</style>
