<!--
  The Settings page (ADR 017 §10): every kept setting on one grouped form.
  It edits the draft only; App.svelte holds base and draft, and the Save bar
  below the page sends the whole form (Settings.Save). Rules: lib/form.ts.
-->
<script lang="ts">
  import UiCard from './UiCard.svelte'
  import UiField from './UiField.svelte'
  import UiNumber from './UiNumber.svelte'
  import UiRadio from './UiRadio.svelte'
  import UiCheck from './UiCheck.svelte'
  import UiButton from './UiButton.svelte'
  import {
    CELL_MODES,
    FIELDS,
    ORDERS,
    ROTATIONS,
    SIZES,
    SOUNDS,
    fileName,
    soundFile,
    volumeField,
    withSoundFile,
    withArrow,
    withConfig,
    withLanguage,
    withRotation,
    type Draft,
    type Errors,
    type NumField,
  } from '../lib/form'
  import {LANGUAGES, t, type Language} from '../lib/i18n'

  interface Props {
    draft: Draft | null
    errors?: Errors
    onchange?: (d: Draft) => void
    // Opens the sound file picker; resolves to the path, '' on cancel.
    onpicksound?: () => Promise<string>
  }

  let {draft, errors = {}, onchange, onpicksound}: Props = $props()

  // Choose: the picked path goes into the draft; Save stores it (ADR 022).
  async function pick(id: string) {
    const path = await onpicksound?.()
    if (path && draft) change(withSoundFile(draft, id, path))
  }

  const change = (d: Draft) => onchange?.(d)
  const set = (f: NumField, v: number) => draft && change(f.set(draft, v))
  const value = (f: NumField) => (draft ? f.get(draft) : NaN)
  // The first error of a row of two inputs: one range text below the row.
  const rowError = (a: NumField, b: NumField) => errors[a.id] ?? errors[b.id]

  const VOLUMES = SOUNDS.map((s) => ({...s, field: volumeField(s.id)}))
  const rotations = ROTATIONS.map((r) => ({value: r, text: `${r}°`}))
  const cellModes = CELL_MODES.map((m) => ({value: m, label: `PORT_SET_CELL_MODE_${m}`}))
  const orders = ORDERS.map((o) => ({value: o, label: `PORT_SET_ORDER_${o}`}))
  const sizes = SIZES.map((s) => ({value: s, label: `PORT_SET_SIZE_${s}`}))
  const languages = LANGUAGES.slice().reverse().map((l) => ({value: l, label: `PORT_SET_LANGUAGE_${l.toUpperCase()}`}))

  let c = $derived(draft?.config)
</script>

{#snippet num(f: NumField, label: string, hint: string)}
  <UiField el="{f.id}Field" {label} {hint}>
    <UiNumber el={f.id} value={value(f)} error={errors[f.id]} oninput={(v) => set(f, v)} />
  </UiField>
{/snippet}

{#snippet pair(el: string, a: NumField, b: NumField, label: string, hint?: string)}
  <UiField {el} {label} {hint}>
    <div class="pair">
      <UiNumber el={a.id} value={value(a)} error={errors[a.id]} message={false} oninput={(v) => set(a, v)} />
      <UiNumber el={b.id} value={value(b)} error={errors[b.id]} message={false} oninput={(v) => set(b, v)} />
    </div>
    {#if rowError(a, b)}
      <div class="error" data-el="{el}/Error" data-i18n="PORT_SET_ALLOWED">
        {$t('PORT_SET_ALLOWED')} {rowError(a, b)?.[0]}–{rowError(a, b)?.[1]}
      </div>
    {/if}
  </UiField>
{/snippet}

<div class="settings" data-el="SettingsPage">
  {#if draft && c}
    <UiCard el="SetSpin" heading="PORT_SET_GROUP_SPIN">
      {@render num(FIELDS.moveSpeed, 'PORT_SET_SPEED', 'PORT_SET_SPEED_HINT')}
      {@render num(FIELDS.acceleration, 'PORT_SET_ACCELERATION', 'PORT_SET_ACCELERATION_HINT')}
      {@render num(FIELDS.decceleration, 'PORT_SET_DECELERATION', 'PORT_SET_DECELERATION_HINT')}
      {@render num(FIELDS.evenMoveTimer, 'PORT_SET_SPIN_TIME', 'PORT_SET_SPIN_TIME_HINT')}
    </UiCard>

    <UiCard el="SetCells" heading="PORT_SET_GROUP_CELLS">
      {@render num(FIELDS.cellWidth, 'PORT_SET_CELL_WIDTH', 'PORT_SET_CELL_WIDTH_HINT')}
      {@render num(FIELDS.cellHeight, 'PORT_SET_CELL_HEIGHT', 'PORT_SET_CELL_HEIGHT_HINT')}
      {@render num(FIELDS.cellGap, 'PORT_SET_GAP', 'PORT_SET_GAP_HINT')}
      {@render num(FIELDS.cellCount, 'PORT_SET_CELL_COUNT', 'PORT_SET_CELL_COUNT_HINT')}
      <UiField el="RotationField" label="PORT_SET_ROTATION" hint="PORT_SET_ROTATION_HINT">
        <UiRadio el="Rotation" row options={rotations} value={c.startRotation} onchange={(v) => change(withRotation(draft!, v))} />
      </UiField>
      <UiField el="CellModeField" label="PORT_SET_CELL_MODE" hint="PORT_SET_CELL_MODE_HINT">
        <UiRadio el="CellMode" row options={cellModes} value={c.cellMode}
          onchange={(v) => change(withConfig(draft!, (x) => (x.cellMode = v)))} />
      </UiField>
    </UiCard>

    <UiCard el="SetChoosing" heading="PORT_SET_GROUP_CHOOSING">
      <UiField el="OrderField" label="PORT_SET_ORDER" hint="PORT_SET_ORDER_{c.allowDuplicates}_HINT">
        <UiRadio el="Order" options={orders} value={c.allowDuplicates}
          onchange={(v) => change(withConfig(draft!, (x) => (x.allowDuplicates = v)))} />
      </UiField>
    </UiCard>

    <UiCard el="SetImage" heading="PORT_SET_GROUP_IMAGE">
      <UiField el="SizeField" label="PORT_SET_SIZE" hint="PORT_SET_SIZE_{c.imageParameters.imageFill}_HINT">
        <UiRadio el="Size" options={sizes} value={c.imageParameters.imageFill}
          onchange={(v) => change(withConfig(draft!, (x) => (x.imageParameters.imageFill = v)))} />
      </UiField>
      <UiField el="SmoothField" label="PORT_SET_SMOOTH" hint="PORT_SET_SMOOTH_HINT">
        <UiCheck el="Smooth" label="PORT_SET_SMOOTH" checked={c.imageParameters.filtation}
          onchange={(on) => change(withConfig(draft!, (x) => (x.imageParameters.filtation = on)))} />
      </UiField>
      {@render pair('ImagePaddingX', FIELDS.paddingLeft, FIELDS.paddingRight, 'PORT_SET_IMAGE_PADDING_X')}
      {@render pair('ImagePaddingY', FIELDS.paddingTop, FIELDS.paddingBottom, 'PORT_SET_IMAGE_PADDING_Y', 'PORT_SET_IMAGE_PADDING_HINT')}
    </UiCard>

    <UiCard el="SetArrows" heading="PORT_SET_GROUP_ARROWS">
      <div class="checks">
        <UiCheck el="ArrowLeftOn" label="PORT_SET_ARROW_LEFT" checked={!!c.arrowsPresence?.[0]}
          onchange={(on) => change(withArrow(draft!, 0, on))} />
        <UiCheck el="ArrowRightOn" label="PORT_SET_ARROW_RIGHT" checked={!!c.arrowsPresence?.[1]}
          onchange={(on) => change(withArrow(draft!, 1, on))} />
        <div class="hint" data-i18n="PORT_SET_ARROWS_HINT">{$t('PORT_SET_ARROWS_HINT')}</div>
      </div>
      <UiField el="arrowSizeField" label="PORT_SET_ARROW_SIZE" hint="PORT_SET_ARROW_SIZE_HINT">
        <UiNumber el={FIELDS.arrowSize.id} value={value(FIELDS.arrowSize)} error={errors[FIELDS.arrowSize.id]} unit="%"
          oninput={(v) => set(FIELDS.arrowSize, v)} />
      </UiField>
    </UiCard>

    <UiCard el="SetField" heading="PORT_SET_GROUP_FIELD">
      {@render pair('FieldPaddingX', FIELDS.fieldLeft, FIELDS.fieldRight, 'PORT_SET_FIELD_PADDING_X')}
      {@render pair('FieldPaddingY', FIELDS.fieldTop, FIELDS.fieldBottom, 'PORT_SET_FIELD_PADDING_Y', 'PORT_SET_FIELD_PADDING_HINT')}
    </UiCard>

    <UiCard el="SetSounds" heading="PORT_SET_GROUP_SOUNDS">
      {#each VOLUMES as s, i (s.id)}
        <UiField el="Volume{s.key}" label="PORT_SET_VOLUME_{s.key}" hint={i === VOLUMES.length - 1 ? 'PORT_SET_VOLUMES_HINT' : undefined}>
          <UiNumber el={s.field.id} value={value(s.field)} error={errors[s.field.id]} unit="%" oninput={(v) => set(s.field, v)} />
        </UiField>
      {/each}
    </UiCard>

    <UiCard el="SetSoundFiles" heading="PORT_SET_GROUP_SOUND_FILES">
      {#each SOUNDS as s, i (s.id)}
        {@const path = soundFile(c, s.id)}
        <UiField el="SoundFile{s.key}" label="PORT_SET_VOLUME_{s.key}" hint={i === SOUNDS.length - 1 ? 'PORT_SET_SOUND_FILES_HINT' : undefined}>
          <div class="file">
            {#if path}
              <span class="name" data-el="SoundFile{s.key}/Name" title={path}>{fileName(path)}</span>
            {:else}
              <span class="name default" data-el="SoundFile{s.key}/Name" data-i18n="PORT_SET_SOUND_DEFAULT">{$t('PORT_SET_SOUND_DEFAULT')}</span>
            {/if}
            <UiButton el="SoundFile{s.key}/Choose" label="PORT_SET_SOUND_CHOOSE" onclick={() => pick(s.id)} />
            <UiButton el="SoundFile{s.key}/Reset" label="PORT_SET_SOUND_RESET" disabled={!path}
              onclick={() => change(withSoundFile(draft!, s.id, ''))} />
          </div>
        </UiField>
      {/each}
    </UiCard>

    <UiCard el="SetLanguage" heading="PORT_SET_GROUP_LANGUAGE">
      <UiField el="LanguageField" label="PORT_SET_LANGUAGE" hint="PORT_SET_LANGUAGE_HINT">
        <UiRadio el="Language" row options={languages} value={draft.language}
          onchange={(l: Language) => change(withLanguage(draft!, l))} />
      </UiField>
    </UiCard>
  {/if}
</div>

<style>
  .settings {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: var(--ui-gap);
    padding: var(--ui-gap);
    font-family: var(--font-ui);
    font-size: var(--ui-font);
  }

  .pair {
    display: flex;
    gap: 12px;
  }

  .checks {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .file {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .name.default {
    color: var(--ui-muted);
  }

  .error {
    color: var(--ui-danger);
    font-size: var(--ui-font-small);
  }

  .hint {
    color: var(--ui-muted);
    font-size: var(--ui-font-small);
    line-height: 1.2;
  }
</style>
