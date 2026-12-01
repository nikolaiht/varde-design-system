<script setup lang="ts">
import { computed, useAttrs, useTemplateRef } from 'vue'
import { describedBy, useFieldIds } from '../../internal/field-ids'
import VdIcon from '../../internal/VdIcon.vue'

export interface VdRadioOption {
  /** What the model is set to when this option is chosen. */
  value: string
  /** The visible label, which also names the radio for assistive technology. */
  label: string
  /** Help text shown under the label, and read out with the radio. */
  description?: string
  /** The option cannot be chosen. Arrow keys skip it. Default: `false`. */
  disabled?: boolean
}

export interface VdRadioGroupProps {
  /** The visible question or heading of the group, which also names it for assistive technology. */
  legend: string
  /** The options to choose between, in the order they are shown. */
  options: VdRadioOption[]
  /** Help text shown between the legend and the options, and read out with the group. */
  description?: string
  /** What is wrong with the choice. When set, the group is marked invalid and the message is shown below the options. */
  error?: string
  /** One of the options must be chosen. Said in text after the legend and to assistive technology. Default: `false`. */
  required?: boolean
  /** The text shown in parentheses after the legend when `required` is set. Default: `må velges`. */
  requiredText?: string
  /** What assistive technology is told before the error message, followed by a colon. Default: `Feil`. */
  errorPrefix?: string
  /** Whether the options are stacked or set side by side, wrapping when there is no room. Default: `vertical`. */
  direction?: 'vertical' | 'horizontal'
  /** The name the chosen value is submitted under. Default: a generated name, unique for each group. */
  name?: string
}

// What the caller passes goes to the fieldset, and its `aria-describedby` is merged with the group's own.
defineOptions({ inheritAttrs: false })

const {
  legend,
  options,
  description,
  error,
  required = false,
  requiredText = 'må velges',
  errorPrefix = 'Feil',
  direction = 'vertical',
  name,
} = defineProps<VdRadioGroupProps>()

/** The value of the chosen option, or `undefined` when none is chosen. */
const model = defineModel<string | undefined>()

const emit = defineEmits<{
  /** Keyboard focus has left the group. Not emitted when focus moves from one of its radios to another. */
  blur: [event: FocusEvent]
}>()

const group = useTemplateRef<HTMLFieldSetElement>('group')

defineExpose({
  /** Moves keyboard focus to the chosen radio, or to the first one that can be chosen when none is. */
  focus: (): void => {
    const radios = '.vd-radio-group__input:not(:disabled)'
    const target = group.value?.querySelector<HTMLInputElement>(`${radios}:checked`) ?? group.value?.querySelector<HTMLInputElement>(radios)
    target?.focus()
  },
})

// `focusout` is sent for every radio that loses focus, and names where focus goes. Only when
// that is outside the group, or nowhere, has the group lost focus. A window that loses focus
// sends it too, with nowhere named, but the radio is still the document's active element and has
// focus again when the window does: the group has not lost it.
function onFocusOut(event: FocusEvent): void {
  const staysIn = event.relatedTarget ?? group.value?.ownerDocument.activeElement
  if (staysIn instanceof Node && group.value?.contains(staysIn)) return
  emit('blur', event)
}

const { inputId, descriptionId, errorId } = useFieldIds()

// The inputs are named by their labels and need no id each, so the field's input id is free to
// be the name that makes them one group.
const groupName = computed(() => name ?? inputId)

const attrs = useAttrs()

/** What the caller already describes the group by comes first, then the description, then the error. */
function describedByIds(): string | undefined {
  const fromCaller = typeof attrs['aria-describedby'] === 'string' ? attrs['aria-describedby'].split(/\s+/) : []
  return describedBy([...fromCaller, description && descriptionId, error && errorId])
}

function optionDescriptionId(index: number): string {
  return `${descriptionId}-${index}`
}
</script>

<template>
  <!--
    The role is `radiogroup`, not the `group` a fieldset has by itself: `aria-invalid` is
    supported on `radiogroup` and deprecated on `group` in WAI-ARIA 1.2
    (https://www.w3.org/TR/wai-aria-1.2/#radiogroup and https://www.w3.org/TR/wai-aria-1.2/#group,
    read 2026-11-30). `aria-required` is set on the group as well, and no radio has the native
    `required`: the browser's own validation is not used.
  -->
  <fieldset
    v-bind="$attrs"
    ref="group"
    class="vd-radio-group"
    role="radiogroup"
    :aria-required="required ? 'true' : undefined"
    :aria-invalid="error ? 'true' : undefined"
    :aria-describedby="describedByIds()"
    @focusout="onFocusOut"
  >
    <legend class="vd-radio-group__legend">
      {{ legend }}
      <span
        v-if="required"
        class="vd-radio-group__required"
      >({{ requiredText }})</span>
    </legend>
    <div
      v-if="description"
      :id="descriptionId"
      class="vd-radio-group__description"
    >
      {{ description }}
    </div>
    <div
      class="vd-radio-group__options"
      :class="`vd-radio-group__options--${direction}`"
    >
      <div
        v-for="(option, index) in options"
        :key="option.value"
        class="vd-radio-group__option"
      >
        <!-- The description is outside the label, so it describes the radio and is not part of its name. -->
        <label
          class="vd-radio-group__label"
          :class="{ 'vd-radio-group__label--disabled': option.disabled }"
        >
          <!-- Native `disabled`, unlike VdButton: a radio that cannot be chosen takes no part in the group's arrow-key cycle. -->
          <input
            v-model="model"
            class="vd-radio-group__input vd-focusable"
            :class="{ 'vd-radio-group__input--invalid': error }"
            type="radio"
            :name="groupName"
            :value="option.value"
            :disabled="option.disabled"
            :aria-describedby="option.description ? optionDescriptionId(index) : undefined"
          >
          <span class="vd-radio-group__label-text">{{ option.label }}</span>
        </label>
        <div
          v-if="option.description"
          :id="optionDescriptionId(index)"
          class="vd-radio-group__option-description"
        >
          {{ option.description }}
        </div>
      </div>
    </div>
    <!--
      The live region. It is in the page before there is an error, so an error that comes later
      is read out. It is polite: the message waits for what is being read to finish. It is atomic:
      when the message changes, the prefix is read with it.
    -->
    <div
      :id="errorId"
      class="vd-radio-group__error-region"
      aria-live="polite"
      aria-atomic="true"
    >
      <div
        v-if="error"
        class="vd-radio-group__error"
      >
        <VdIcon name="danger" />
        <span class="vd-radio-group__error-text"><span class="vd-visually-hidden">{{ errorPrefix }}: </span>{{ error }}</span>
      </div>
    </div>
  </fieldset>
</template>

<style scoped>
.vd-radio-group {
  /* The room above and below a one-line label that makes its row as tall as the smallest target. */
  --vd-radio-group-row-inset: calc((var(--vd-size-target-min) - var(--vd-size-control)) / 2);

  min-inline-size: 0;
  margin: 0;
  padding: 0;
  border: 0;
  /*
   * A word that is wider than the space it has is hyphenated, by the rules of the language the
   * page states in `lang`. Where the browser has no rules for that language, or a part still
   * does not fit, the word is broken where it must be, not left to stick out.
   */
  hyphens: auto;
  overflow-wrap: break-word;
}

.vd-radio-group__legend {
  /* A legend is as wide as its text asks for. Held to the width of the group, it wraps, and a word that is too long for it breaks. */
  box-sizing: border-box;
  max-inline-size: 100%;
  padding: 0;
  color: var(--vd-color-text-default);
  font-weight: var(--vd-font-weight-medium);
}

.vd-radio-group__required {
  color: var(--vd-color-text-subtle);
  font-weight: var(--vd-font-weight-regular);
}

.vd-radio-group__description {
  margin-block-start: var(--vd-space-xs);
  color: var(--vd-color-text-subtle);
}

/* The gap between two options is wider than the one between a label and its own description. */
.vd-radio-group__options {
  display: flex;
  gap: var(--vd-space-s) var(--vd-space-l);
  margin-block-start: var(--vd-space-xs);
}

.vd-radio-group__options--vertical {
  flex-direction: column;
}

.vd-radio-group__options--horizontal {
  flex-flow: row wrap;
}

/* The room is padding, not centring, so a label of several lines keeps it above and below. */
.vd-radio-group__label {
  display: flex;
  align-items: start;
  gap: var(--vd-space-s);
  box-sizing: border-box;
  min-block-size: var(--vd-size-target-min);
  padding-block: var(--vd-radio-group-row-inset);
  color: var(--vd-color-text-default);
  cursor: pointer;
}

/* The text beside a radio or an icon may be narrower than its longest word, so that word breaks and does not stick out of the group. */
.vd-radio-group__label-text,
.vd-radio-group__error-text {
  min-inline-size: 0;
}

.vd-radio-group__label--disabled {
  color: var(--vd-color-text-subtle);
  cursor: not-allowed;
}

/*
 * Starts where the label text starts, past the radio and the gap after it, and is drawn up
 * into the room under the label text, so it sits close to its own label.
 */
.vd-radio-group__option-description {
  margin-block-start: calc(var(--vd-space-2xs) - var(--vd-radio-group-row-inset));
  padding-inline-start: calc(var(--vd-size-control) + var(--vd-space-s));
  color: var(--vd-color-text-subtle);
}

/*
 * Each state has a sign of its own that does not rest on colour and is kept in forced colours,
 * and the signs combine: the dot is chosen, the wider border is an error, the dashed border is
 * unavailable.
 */
.vd-radio-group__input {
  display: grid;
  flex: none;
  place-content: center;
  box-sizing: border-box;
  inline-size: var(--vd-size-control);
  block-size: var(--vd-size-control);
  margin: 0;
  border: var(--vd-border-width-default) solid var(--vd-color-border-strong);
  border-radius: var(--vd-radius-full);
  background-color: var(--vd-color-surface-raised);
  color: var(--vd-color-border-action);
  cursor: inherit;
  appearance: none;
}

.vd-radio-group__input:checked {
  border-color: var(--vd-color-border-action);
}

/* The dot is all border, half as wide as the radio. A border is still drawn in forced colours, a background is not. */
.vd-radio-group__input:checked::before {
  border: calc(var(--vd-size-control) / 4) solid currentColor;
  border-radius: var(--vd-radius-full);
  content: '';
}

/*
 * The error border, on every radio of a group with an error. The selector names the input class
 * as well, so it is as specific as the chosen rule above, and it comes after it: a chosen radio
 * has the error border's width and its colour. The dot keeps the action colour. The disabled
 * rule below is as specific and comes last, so a radio that cannot be chosen keeps its plain
 * dashed border, in the wider width.
 */
.vd-radio-group__input.vd-radio-group__input--invalid {
  border-width: var(--vd-border-width-strong);
  border-color: var(--vd-color-border-danger);
}

.vd-radio-group__input:disabled {
  border-style: dashed;
  border-color: var(--vd-color-border-strong);
  background-color: var(--vd-color-surface-subtle);
  color: var(--vd-color-border-strong);
}

/*
 * In forced colours every colour above is replaced, and with it the disabled look. The system's
 * own colour for what is unavailable takes its place, on the radio, its dot and its label.
 */
@media (forced-colors: active) {
  .vd-radio-group__label--disabled {
    color: GrayText;
  }

  .vd-radio-group__input:disabled {
    border-color: GrayText;
    color: GrayText;
  }
}

/* The margin is on the message, not the region: the region is always there, and empty it takes no room. */
.vd-radio-group__error {
  /* Holds the visually hidden error prefix, which is positioned. */
  position: relative;
  display: flex;
  align-items: start;
  gap: var(--vd-space-xs);
  margin-block-start: var(--vd-space-xs);
  color: var(--vd-color-text-danger);
}
</style>
