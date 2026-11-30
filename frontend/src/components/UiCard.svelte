<!-- A card of the plain panel style (ADR 017 §4): a title, then its content. -->
<script lang="ts">
  import type {Snippet} from 'svelte'
  import {t} from '../lib/i18n'

  interface Props {
    el: string
    // i18n key of the title.
    heading: string
    children?: Snippet
  }

  let {el, heading, children}: Props = $props()
</script>

<section class="card" data-el={el}>
  <h2 class="title" data-i18n={heading}>{$t(heading)}</h2>
  {@render children?.()}
</section>

<style>
  .card {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: var(--ui-gap);
    border: 1px solid var(--ui-line);
    border-radius: var(--ui-radius);
    background: var(--ui-card);
  }

  .title {
    margin: 0;
    font-size: var(--ui-font-title);
    font-weight: 400;
    line-height: 1.2;
  }
</style>
