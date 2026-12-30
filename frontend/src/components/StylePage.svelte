<!--
  The Style page (ADR 026): how the work window and the OBS page look.
  Looks only; what the roulette does stays on the Settings page.
  It edits the draft like SettingsPage; App.svelte shows the Save bar below.
-->
<script lang="ts">
  import UiCard from './UiCard.svelte'
  import UiField from './UiField.svelte'
  import UiRadio from './UiRadio.svelte'
  import {withConfig, type Draft} from '../lib/form'
  import {STYLES} from '../lib/theme'

  interface Props {
    draft: Draft | null
    onchange?: (d: Draft) => void
  }

  let {draft, onchange}: Props = $props()

  const styles = STYLES.map((s) => ({value: s as string, label: `PORT_STYLE_${s.toUpperCase()}`}))
</script>

<div class="style" data-el="StylePage">
  {#if draft}
    <UiCard el="StyleLook" heading="PORT_STYLE_GROUP">
      <UiField el="StyleField" label="PORT_STYLE_LOOK" hint="PORT_STYLE_{draft.config.style.toUpperCase()}_HINT">
        <UiRadio el="Style" options={styles} value={draft.config.style}
          onchange={(v) => onchange?.(withConfig(draft!, (c) => (c.style = v)))} />
      </UiField>
    </UiCard>
  {/if}
</div>

<style>
  .style {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: var(--ui-gap);
    padding: var(--ui-gap);
    font-family: var(--font-ui);
    font-size: var(--ui-font);
  }
</style>
