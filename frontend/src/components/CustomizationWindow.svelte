<!--
  Tab 5 (CustomizationWindowPrefab): sprite colors, arrow toggles and geometry,
  field and cell padding, sound volumes and previews.
  Rows and sizes: lib/customization.ts; value changes: lib/settings.ts.
  Theme files and custom sprite/sound files are not ported yet: those buttons are inert.
  The language buttons come from Rulka's main-menu settings window (ADR 013).
  The two lists keep the wheel: since P6.3 the Settings page scrolls around them.
-->
<script lang="ts">
  import GridButton from './GridButton.svelte'
  import NumberField from './NumberField.svelte'
  import Scrollbar from './Scrollbar.svelte'
  import TintedImage from './TintedImage.svelte'
  import {contentTop, drag, handle, wheel} from '../lib/contentList'
  import {
    ARROWS_TOP, AUDIO_H, AUDIO_VIEW, FIELD_TOP, IMAGES_H, IMAGES_VIEW, PADDING_TOP, ROW_STEP, SOUND_ROWS, SPRITE_ROWS,
    LANGUAGE_BUTTONS, THEME_BUTTONS, fileName, topScroll,
  } from '../lib/customization'
  import {
    ARROW_FIELDS, FIELD_SIZE_FIELDS, PADDING_FIELDS, colorInput, sliderBoxes, sliderValue, soundVolume, spriteColor,
    withArrow, withColor, withDefaultFile, withValue, withVolume, type ColorPart, type NumField,
  } from '../lib/settings'
  import {SLIDER_FILL, SLIDER_SHELL} from '../lib/sprites'
  import {DEFAULT_SOUND, DEFAULT_SPRITE, t, type Language} from '../lib/i18n'
  import type {Config} from '../lib/model'
  import type {SoundId} from '../lib/sound'
  import Sliced from './Sliced.svelte'
  import loadImage from '../assets/icons/loadImage.png'
  import removeSound from '../assets/icons/removeSound.png'
  import innerColor from '../assets/icons/innerColor.png'
  import outerColor from '../assets/icons/outerColor.png'
  import leftArrowOff from '../assets/icons/leftArrowOff.png'
  import leftArrowOn from '../assets/icons/leftArrowOn.png'
  import rightArrowOn from '../assets/icons/rightArrowOn.png'
  import openSound from '../assets/icons/openSound.png'
  import rollButton from '../assets/icons/rollButton.png'
  import stopIcon from '../assets/icons/stop.png'
  import handleSprite from '../assets/sprites/handle.png'

  interface Props {
    config?: Config | null
    // Sound rows whose preview plays.
    playing?: Set<string>
    onConfig?: (c: Config) => void
    onTestSound?: (id: SoundId) => void
    // UI language and the language buttons (ADR 013).
    language?: Language
    onLanguage?: (lang: Language) => void
  }

  let {config = null, playing = new Set(), onConfig, onTestSound, language, onLanguage}: Props = $props()

  const edit = (fn: (c: Config) => Config) => config && onConfig?.(fn(config))
  const hex = (id: string, part: ColorPart) => (config ? colorInput(spriteColor(config, id, part)) : '#ffffff')
  const value = (f: NumField) => (config ? f.get(config) : 0)
  const setValue = (f: NumField) => (v: number) => edit((c) => withValue(c, f, v))

  let imagesScroll = $state(topScroll(IMAGES_H, IMAGES_VIEW))
  let audioScroll = $state(topScroll(AUDIO_H, AUDIO_VIEW))

  // Arrow geometry fields: input box and label box (ArrowsConfiguration (1)).
  const ARROW_BOXES = [
    {left: 20, top: 0, label: 90},
    {left: 187, top: 0, label: 122},
    {left: 65, top: 52, label: 235},
  ]

  // Volume slider: pointer to value, in reference px.
  function slide(e: PointerEvent, id: string) {
    const el = e.currentTarget as HTMLElement
    el.setPointerCapture?.(e.pointerId)
    const set = (ev: PointerEvent) => {
      const r = el.getBoundingClientRect()
      const k = r.width / el.offsetWidth || 1
      edit((c) => withVolume(c, id, sliderValue((ev.clientX - r.left) / k)))
    }
    set(e)
    const end = () => {
      el.removeEventListener('pointermove', set)
      el.removeEventListener('pointerup', end)
    }
    el.addEventListener('pointermove', set)
    el.addEventListener('pointerup', end)
  }
</script>

<div class="window" data-el="CustomizationWindowPrefab">
  <GridButton button={THEME_BUTTONS.save} />
  <GridButton button={THEME_BUTTONS.load} />
  <GridButton button={THEME_BUTTONS.reset} />
  {#each ['en', 'ru'] as const as lang (lang)}
    <GridButton button={LANGUAGE_BUTTONS[lang]} pressed={language === lang} onclick={() => onLanguage?.(lang)} />
  {/each}

  <div class="part images" data-el="ImageCustomizationPart">
    <div class="header" data-el="ImageHeader" data-i18n="HEADER_CUSTOMIZATION_CUSTOM_IMAGES">
      {$t('HEADER_CUSTOMIZATION_CUSTOM_IMAGES')}
    </div>
    <div
      class="viewport"
      data-el="ImageCustomizationPart/Viewport"
      style:height="{IMAGES_VIEW}px"
      onwheel={(e) => (e.preventDefault(), (imagesScroll = wheel(imagesScroll, e.deltaY, IMAGES_H, IMAGES_VIEW)))}
    >
      <div class="content" style:top="{contentTop(imagesScroll, IMAGES_H, IMAGES_VIEW)}px" style:height="{IMAGES_H}px">
        {#each SPRITE_ROWS as row, i (row.id)}
          {@const sprite = config?.customSprites?.find((s) => s.elementID === row.id)}
          <div class="row" data-el={row.el} data-id={row.id} style:top="{i * ROW_STEP}px">
            <div class="name" data-el="SpriteName" data-i18n={row.label}>{$t(row.label)}</div>
            <div class="path" data-el="SpritePath">{fileName(sprite?.filePath) || DEFAULT_SPRITE}</div>
            <div class="sample" data-el="SpriteSample"><TintedImage src={row.sample} contain /></div>
            <button type="button" class="small" data-el="LoadButton" data-tooltip="TOOLTIP_OPEN" data-inert=""
              style:left="168px"><img src={loadImage} alt="" /></button>
            <button type="button" class="small" data-el="ClearButton" data-tooltip="TOOLTIP_DEFAULT_SPRITE"
              style:left="202px" onclick={() => edit((c) => withDefaultFile(c, 'customSprites', row.id))}>
              <img src={removeSound} alt="" />
            </button>
            {#if row.arrow === undefined}
              <label class="small color" data-el="InnerColor" data-tooltip="TOOLTIP_INNER_COLOR" style:left="236px">
                <TintedImage src={innerColor} tint={hex(row.id, 'innerColor')} />
                <img class="frame" src={leftArrowOff} alt="" />
                <input type="color" value={hex(row.id, 'innerColor')}
                  oninput={(e) => edit((c) => withColor(c, row.id, 'innerColor', e.currentTarget.value))} />
              </label>
              <label class="small color" data-el="OuterColor" data-tooltip="TOOLTIP_OUTER_COLOR" style:left="270px">
                <span class="outer-swatch"><TintedImage src={outerColor} tint={hex(row.id, 'outerColor')} /></span>
                <img class="frame" src={leftArrowOff} alt="" />
                <input type="color" value={hex(row.id, 'outerColor')}
                  oninput={(e) => edit((c) => withColor(c, row.id, 'outerColor', e.currentTarget.value))} />
              </label>
            {:else}
              {@const on = !!config?.arrowsPresence?.[row.arrow]}
              <label class="small color" data-el="OuterColor" data-tooltip="TOOLTIP_OUTER_COLOR" style:left="236px">
                <TintedImage src={innerColor} tint={hex(row.id, 'outerColor')} />
                <input type="color" value={hex(row.id, 'outerColor')}
                  oninput={(e) => edit((c) => withColor(c, row.id, 'outerColor', e.currentTarget.value))} />
              </label>
              <button
                type="button"
                class="small"
                data-el={row.arrow === 0 ? 'LeftArrowToggle' : 'RightArrowToggle'}
                data-tooltip={row.arrow === 0 ? 'TOOLTIP_LEFT_ARROW' : 'TOOLTIP_RIGHT_ARROW'}
                aria-pressed={on}
                style:left="270px"
                onclick={() => edit((c) => withArrow(c, row.arrow!, !on))}
              >
                <img src={on ? (row.arrow === 0 ? leftArrowOn : rightArrowOn) : leftArrowOff} alt="" />
              </button>
            {/if}
            {#if row.size}
              <div class="size" data-el="PreferedSize" data-tooltip="TOOLTIP_PREFERED_SIZE">{row.size}</div>
            {/if}
          </div>
        {/each}

        <div class="block" data-el="ArrowsConfiguration (1)" style:top="{ARROWS_TOP}px" style:height="100px">
          {#each ARROW_FIELDS as f, i (f.el)}
            {@const b = ARROW_BOXES[i]}
            <NumberField field={f} value={value(f)} left={b.left} top={b.top} width={64} size={16} onvalue={setValue(f)} />
            <div class="arrow-label" data-el="{f.el}/FieldName" data-i18n={f.label} data-tooltip="{f.label}_DESC"
              style:left="{b.left + 64}px" style:top="{b.top - 1}px" style:width="{b.label}px">{$t(f.label!)}</div>
          {/each}
        </div>

        {#each [{el: 'FieldParameters', top: FIELD_TOP, label: 'TOOLTIP_FIELD_PADDING', fields: FIELD_SIZE_FIELDS},
                {el: 'FieldParameters (1)', top: PADDING_TOP, label: 'TOOLTIP_CELL_PADDING', fields: PADDING_FIELDS}] as blk (blk.el)}
          <div class="block" data-el={blk.el} style:top="{blk.top}px" style:height="82.2px">
            <div class="block-name" data-i18n={blk.label}>{$t(blk.label)}</div>
            {#each blk.fields as f, i (f.el)}
              <NumberField field={f} value={value(f)} left={i * 95} top={23.8} width={64} size={16} onvalue={setValue(f)} />
              <div class="mark" style:left="{i * 95 + 64}px">{f.mark}</div>
            {/each}
          </div>
        {/each}
      </div>
    </div>
    <Scrollbar
      el="SpritesScrollbar"
      track={SLIDER_SHELL}
      handleSprite={SLIDER_FILL}
      handle={handle(imagesScroll, IMAGES_H, IMAGES_VIEW, IMAGES_VIEW)}
      ondrag={(dy) => (imagesScroll = drag(imagesScroll, dy, IMAGES_H, IMAGES_VIEW, IMAGES_VIEW))}
    />
  </div>

  <div class="part audio" data-el="AudioCustomizationPart">
    <div class="header" data-el="AudioHeader" data-i18n="HEADER_CUSTOMIZATION_CUSTOM_AUDIO">
      {$t('HEADER_CUSTOMIZATION_CUSTOM_AUDIO')}
    </div>
    <div
      class="viewport"
      data-el="AudioCustomizationPart/Viewport"
      style:height="{AUDIO_VIEW}px"
      onwheel={(e) => (e.preventDefault(), (audioScroll = wheel(audioScroll, e.deltaY, AUDIO_H, AUDIO_VIEW)))}
    >
      <div class="content" style:top="{contentTop(audioScroll, AUDIO_H, AUDIO_VIEW)}px" style:height="{AUDIO_H}px">
        {#each SOUND_ROWS as row, i (row.id)}
          {@const snd = config?.customSounds?.find((s) => s.elementID === row.id)}
          {@const vol = sliderBoxes(config ? soundVolume(config, row.id) : 1)}
          <div class="row" data-el={row.el} data-id={row.id} style:top="{i * ROW_STEP}px">
            <div class="sound-name" data-el="SoundName" data-i18n={row.label}>{$t(row.label)}</div>
            <div class="path" data-el="SoundPath">{fileName(snd?.filePath) || DEFAULT_SOUND}</div>
            <button type="button" class="small" data-el="LoadButton" data-tooltip="TOOLTIP_OPEN" data-inert=""
              style:left="201px"><img src={openSound} alt="" /></button>
            <button type="button" class="small" data-el="PlayButton" data-tooltip="TOOLTIP_PLAY"
              aria-pressed={playing.has(row.id)} style:left="236px" onclick={() => onTestSound?.(row.id)}>
              <img src={playing.has(row.id) ? stopIcon : rollButton} alt="" />
            </button>
            <button type="button" class="small" data-el="ClearButton" data-tooltip="TOOLTIP_DEFAULT_SOUND"
              style:left="271px" onclick={() => edit((c) => withDefaultFile(c, 'customSounds', row.id))}>
              <img src={removeSound} alt="" />
            </button>
            <div class="slider" data-el="VolumeSlider" role="slider" aria-valuemin="0" aria-valuemax="1"
              aria-valuenow={config ? soundVolume(config, row.id) : 1} tabindex="-1"
              onpointerdown={(e) => slide(e, row.id)}>
              <div class="slider-bg"><Sliced sprite={SLIDER_SHELL} /></div>
              <div class="slider-fill" data-el="Fill" style:width="{vol.fill}px"><Sliced sprite={SLIDER_SHELL} /></div>
              <img class="slider-handle" data-el="Handle" src={handleSprite} alt="" style:left="{vol.handle}px" />
            </div>
          </div>
        {/each}
      </div>
    </div>
    <Scrollbar
      el="AudioScrollbar"
      track={SLIDER_SHELL}
      handleSprite={SLIDER_FILL}
      handle={handle(audioScroll, AUDIO_H, AUDIO_VIEW, AUDIO_VIEW)}
      ondrag={(dy) => (audioScroll = drag(audioScroll, dy, AUDIO_H, AUDIO_VIEW, AUDIO_VIEW))}
    />
  </div>
</div>

<style>
  .window {
    position: absolute;
    inset: 0;
  }

  button {
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
  }

  img {
    display: block;
  }

  /* ImageCustomizationPart: top 68, 476 tall. AudioCustomizationPart: bottom 68, 340 tall. */
  .part {
    position: absolute;
    left: 0;
    right: 0;
  }

  .images {
    top: 68px;
    height: 476px;
  }

  .audio {
    bottom: 68px;
    height: 340px;
  }

  .header {
    position: absolute;
    left: 0;
    right: 0;
    top: 0;
    height: 45px;
    display: flex;
    align-items: flex-end;
    justify-content: center;
    font-size: var(--font-size-label);
    line-height: 1;
    white-space: nowrap;
  }

  .viewport {
    position: absolute;
    left: 0;
    top: 50px;
    width: 374px;
    overflow: hidden;
  }

  .content {
    position: absolute;
    left: 0;
    width: 374px;
  }

  .part :global([data-el='SpritesScrollbar']),
  .part :global([data-el='AudioScrollbar']) {
    left: 379px;
    width: 20px;
    top: 50px;
    bottom: 0;
  }

  .row {
    position: absolute;
    left: 0;
    width: 374px;
    height: 60px;
  }

  .name,
  .sound-name {
    position: absolute;
    top: 0;
    height: 30px;
    display: flex;
    align-items: center;
    font-size: 16px;
    white-space: nowrap;
  }

  .name {
    left: 0;
    width: 118px;
  }

  .sound-name {
    left: 5px;
    width: 175px;
  }

  /* Path input: its placeholder ("Default Sprite" / "Default Sound"), 8 px italic. */
  .path {
    position: absolute;
    left: 5px;
    top: 30px;
    width: 113px;
    height: 30px;
    display: flex;
    align-items: center;
    font-size: 8px;
    font-style: italic;
    white-space: nowrap;
    overflow: hidden;
  }

  .sample {
    position: absolute;
    left: 118px;
    top: 6px;
    width: 48px;
    height: 48px;
  }

  .small {
    position: absolute;
    top: 14px;
    width: 32px;
    height: 32px;
  }

  .small img {
    width: 100%;
    height: 100%;
  }

  .color {
    cursor: pointer;
  }

  .frame {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }

  /* OuterColor: 22x22 swatch inside its 32x32 Border. */
  .outer-swatch {
    position: absolute;
    left: 5px;
    top: 5px;
    width: 22px;
    height: 22px;
  }

  /* The native picker stands in for Rulka's ColorPickerWindow. */
  .color input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    padding: 0;
    border: 0;
    opacity: 0;
    cursor: pointer;
  }

  .size {
    position: absolute;
    left: 303px;
    top: 0;
    width: 71px;
    height: 60px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 12px;
  }

  .block {
    position: absolute;
    left: 0;
    width: 374px;
  }

  .arrow-label {
    position: absolute;
    height: 50px;
    display: flex;
    align-items: center;
    font-size: 18px;
    line-height: 1.1;
  }

  .block-name {
    position: absolute;
    left: 0;
    top: 0;
    width: 374px;
    height: 25px;
    text-align: center;
    font-size: 16px;
    white-space: nowrap;
  }

  .mark {
    position: absolute;
    top: 22.8px;
    width: 40px;
    height: 50px;
    display: flex;
    align-items: center;
    font-size: 24px;
  }

  /* VolumeSlider 64x14: track 7 px tall in the middle, handle 18x14. */
  .slider {
    position: absolute;
    left: 306px;
    top: 23px;
    width: 64px;
    height: 14px;
    cursor: pointer;
    touch-action: none;
  }

  .slider-bg,
  .slider-fill {
    position: absolute;
    left: 0;
    top: 3.5px;
    height: 7px;
  }

  .slider-bg {
    width: 64px;
  }

  .slider-handle {
    position: absolute;
    top: 0;
    width: 18px;
    height: 14px;
    object-fit: contain;
  }
</style>
