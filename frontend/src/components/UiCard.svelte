<!-- A group card in Rulka's look (ADR 020): a centred title as in Rulka's
     settings window, then the content in a dark olive ring. -->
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

<section class="card rk-group" data-el={el}>
  <h2 class="title" data-i18n={heading}>{$t(heading)}</h2>
  {@render children?.()}
</section>

<style>
  .card {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 6px 4px 10px;
  }

  .title {
    margin: 0;
    font-size: var(--ui-font-title);
    font-weight: 400;
    line-height: 1.2;
    text-align: center;
  }
</style>
