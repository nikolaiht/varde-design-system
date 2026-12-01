<script setup lang="ts">
import { computed, useId } from 'vue'
import VdIcon from '../../internal/VdIcon.vue'
import { meterState } from './meter-state'

export interface VdMeterProps {
  /** The visible label, which also names the meter for assistive technology. */
  label: string
  /**
   * The amount measured. Outside the range it is shown as the nearest end of it. `undefined`, or
   * a number that is not finite, means the value is not known yet: the label and the value text
   * are then shown with an empty bar, which is not presented as a meter. The prop is required,
   * so `undefined` has to be passed and cannot be left out.
   */
  value: number | undefined
  /** The upper end of the range. */
  max: number
  /** The lower end of the range. Default: `0`. */
  min?: number
  /** The amount in words, with its unit, for example `212 av 300 minutter brukt`. It is shown beside the label and read out as the meter's value. */
  valueText: string
  /**
   * Where the meter turns to the warning and the danger tone. Each is a fraction of the range,
   * from 0 to 1: `{ warning: 0.75, danger: 0.95 }` warns from 75 percent and is in danger from
   * 95 percent. A tone is reached when the filled share is at or above its threshold. `danger`
   * should not be below `warning`: danger wins wherever both are reached, so the warning tone
   * would never show. Default: none, the meter is always neutral.
   */
  thresholds?: { warning?: number; danger?: number }
  /**
   * What assistive technology is told when the meter is in the warning or the danger tone. It
   * is read with the value text and added to the meter's value. Default:
   * `{ warning: 'Nærmer seg grensen', danger: 'Grensen er nådd' }`.
   */
  toneLabels?: { warning?: string; danger?: string }
}

const { label, value, max, min = 0, valueText, thresholds, toneLabels = {} } = defineProps<VdMeterProps>()

const TONE_LABELS = { warning: 'Nærmer seg grensen', danger: 'Grensen er nådd' } as const

const labelId = useId()

const state = computed(() => meterState({ value, min, max, thresholds }))

/** The tone that has a sign of its own, or nothing when the meter is neutral or its value unknown. */
const tone = computed(() => (state.value.known && state.value.tone !== 'neutral' ? state.value.tone : undefined))

const toneLabel = computed(() => (tone.value ? (toneLabels[tone.value] ?? TONE_LABELS[tone.value]) : undefined))

/** What the meter reads out as its value: the value text, and then the tone when there is one. */
const spokenValue = computed(() => (toneLabel.value ? `${valueText}. ${toneLabel.value}` : valueText))
</script>

<template>
  <div class="vd-meter">
    <!--
      The label and the value text are outside the element with the role: what is inside a meter
      is not presented to assistive technology.
    -->
    <div class="vd-meter__header">
      <span
        :id="labelId"
        class="vd-meter__label"
      >{{ label }}</span>
      <span class="vd-meter__value">
        <!-- The signs of the tone that do not rest on the colour of the fill: an icon to see and a label to hear. -->
        <template v-if="tone">
          <VdIcon
            :class="`vd-meter__icon--${tone}`"
            :name="tone"
          />
          <span class="vd-visually-hidden">{{ toneLabel }}: </span>
        </template>
        <span class="vd-meter__value-text">{{ valueText }}</span>
      </span>
    </div>
    <!--
      A value that is not known is not a meter: there is nothing to measure and no valid range to
      give. The label and the value text above are then plain text, and the empty bar is only
      drawn, not presented.
    -->
    <div
      class="vd-meter__bar"
      :role="state.known ? 'meter' : undefined"
      :aria-hidden="state.known ? undefined : 'true'"
      :aria-labelledby="state.known ? labelId : undefined"
      :aria-valuemin="state.known ? state.min : undefined"
      :aria-valuemax="state.known ? state.max : undefined"
      :aria-valuenow="state.known ? state.now : undefined"
      :aria-valuetext="state.known ? spokenValue : undefined"
    >
      <!-- The width is an attribute of the drawing, a share of the track, so no inline style is needed. -->
      <svg
        class="vd-meter__track"
        aria-hidden="true"
        focusable="false"
      >
        <rect
          class="vd-meter__fill"
          :class="`vd-meter__fill--${state.known ? state.tone : 'neutral'}`"
          x="0"
          y="0"
          height="100%"
          :width="`${(state.known ? state.fraction : 0) * 100}%`"
        />
      </svg>
    </div>
  </div>
</template>

<style scoped>
.vd-meter {
  display: flex;
  flex-direction: column;
  gap: var(--vd-space-xs);
  color: var(--vd-color-text-default);
  /*
   * A word that is wider than the space it has is hyphenated, by the rules of the language the
   * page states in `lang`. Where the browser has no rules for that language, or a part still
   * does not fit, the word is broken where it must be, not left to stick out.
   */
  hyphens: auto;
  overflow-wrap: break-word;
}

/* The label at the start and the value text at the end. They wrap onto two lines when there is no room for both. */
.vd-meter__header {
  display: flex;
  flex-wrap: wrap;
  align-items: start;
  justify-content: space-between;
  column-gap: var(--vd-space-m);
}

/* Each part may be narrower than its longest word, so that word breaks and does not stick out of the meter. */
.vd-meter__label,
.vd-meter__value,
.vd-meter__value-text {
  min-inline-size: 0;
}

.vd-meter__label {
  font-weight: var(--vd-font-weight-medium);
}

.vd-meter__value {
  /* Holds the visually hidden tone label, which is positioned. */
  position: relative;
  display: flex;
  align-items: start;
  gap: var(--vd-space-xs);
}

.vd-meter__icon--warning {
  color: var(--vd-color-text-warning);
}

.vd-meter__icon--danger {
  color: var(--vd-color-text-danger);
}

/*
 * The border is a real border, not only the colour of the track: a background is replaced in
 * forced colours and a border is still drawn, so the extent of the range is kept there.
 */
.vd-meter__bar {
  overflow: hidden;
  border: var(--vd-border-width-default) solid var(--vd-color-border-strong);
  border-radius: var(--vd-radius-full);
}

.vd-meter__track {
  display: block;
  inline-size: 100%;
  block-size: var(--vd-space-s);
  background-color: var(--vd-color-fill-track);
}

.vd-meter__fill--neutral {
  fill: var(--vd-color-fill-neutral);
}

.vd-meter__fill--warning {
  fill: var(--vd-color-fill-warning);
}

.vd-meter__fill--danger {
  fill: var(--vd-color-fill-danger);
}

/*
 * In forced colours the track takes the system's ground, and the fill is drawn in the system's
 * text colour, so the filled share stands out from the rest of the range whatever the tone. The
 * tone icon is set to the text colour too, and the shape of the icon is what says the tone there.
 */
@media (forced-colors: active) {
  .vd-meter__icon--warning,
  .vd-meter__icon--danger {
    color: CanvasText;
  }

  .vd-meter__track {
    background-color: Canvas;
  }

  .vd-meter__fill {
    fill: CanvasText;
  }
}
</style>
