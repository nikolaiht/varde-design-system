<script setup lang="ts">
import { useAttrs, useTemplateRef } from 'vue'
import { splitAttrs } from '../../internal/attrs'
import { describedBy, useFieldIds } from '../../internal/field-ids'

export interface VdSwitchProps {
  /** The visible label, which also names the switch for assistive technology. */
  label: string
  /** Help text shown under the label, and read out with the switch. */
  description?: string
  /**
   * The setting cannot be changed. The switch keeps focus and stays in the tab order, so it can
   * still be found and read, but it does not change. Default: `false`.
   */
  disabled?: boolean
  /** The name the switch is submitted under when it is on. */
  name?: string
}

// The root is a wrapper. A `class` and a `style` from the caller go to the root, and everything
// else is put on the input by hand.
defineOptions({ inheritAttrs: false })

const { label, description, disabled = false, name } = defineProps<VdSwitchProps>()

/** Whether the switch is on. Default: `false`. */
const model = defineModel<boolean>({ default: false })

const emit = defineEmits<{
  /** The switch was clicked, by pointer, by keyboard or through its label. Not emitted while disabled. */
  click: [event: MouseEvent]
}>()

const input = useTemplateRef<HTMLInputElement>('input')

defineExpose({
  /** Moves keyboard focus to the switch. */
  focus: (): void => input.value?.focus(),
})

const attrs = useAttrs()

const { inputId, descriptionId } = useFieldIds(typeof attrs.id === 'string' ? attrs.id : undefined)

// What the caller says describes the switch comes first, then the switch's own description.
function describedByIds(): string | undefined {
  const fromCaller = typeof attrs['aria-describedby'] === 'string' ? attrs['aria-describedby'].split(/\s+/) : []
  return describedBy([...fromCaller, description && descriptionId])
}

// A click is what changes a checkbox, from the pointer, from Space and from the label alike, so
// a disabled switch stops it there and the browser leaves the box as it was. It also keeps the
// click from what the switch sits in, as with a native disabled control. The caller's listener
// is an event of the component, not a listener on the input, so it is only told of a click that
// counts.
function onClick(event: MouseEvent): void {
  if (disabled) {
    event.preventDefault()
    event.stopPropagation()
    return
  }
  emit('click', event)
}

// A click on the label is an event of its own, sent before the browser passes it on to the
// switch. On a disabled switch it ends here: it is not passed on, and it does not go further up.
function onLabelClick(event: MouseEvent): void {
  if (!disabled) return
  event.preventDefault()
  event.stopPropagation()
}

function onChange(event: Event): void {
  model.value = (event.target as HTMLInputElement).checked
}
</script>

<template>
  <div
    class="vd-switch"
    :class="splitAttrs($attrs).root.class"
    :style="splitAttrs($attrs).root.style"
  >
    <div class="vd-switch__row">
      <input
        v-bind="splitAttrs($attrs).control"
        :id="inputId"
        ref="input"
        class="vd-switch__input vd-focusable"
        type="checkbox"
        role="switch"
        :name="name"
        :checked="model"
        :aria-disabled="disabled ? 'true' : undefined"
        :aria-describedby="describedByIds()"
        @click="onClick"
        @change="onChange"
      >
      <label
        class="vd-switch__label"
        :class="{ 'vd-switch__label--disabled': disabled }"
        :for="inputId"
        @click="onLabelClick"
      >{{ label }}</label>
    </div>
    <!-- Outside the label, so it describes the switch and is not part of its name. -->
    <div
      v-if="description"
      :id="descriptionId"
      class="vd-switch__description"
    >
      {{ description }}
    </div>
  </div>
</template>

<style scoped>
.vd-switch {
  /*
   * A word that is wider than the space it has is hyphenated, by the rules of the language the
   * page states in `lang`. Where the browser has no rules for that language, or a part still
   * does not fit, the word is broken where it must be, not left to stick out.
   */
  hyphens: auto;
  overflow-wrap: break-word;
}

.vd-switch__row {
  display: flex;
  align-items: center;
  gap: var(--vd-space-s);
}

/*
 * As tall as the smallest target, with its text in the middle. The room is padding, the same
 * above and below a line of text, so the label is a plain block that wraps its text, and it may
 * be narrower than its longest word, so that word breaks and does not stick out of the switch.
 */
.vd-switch__label {
  box-sizing: border-box;
  min-inline-size: 0;
  min-block-size: var(--vd-size-target-min);
  padding-block: calc((var(--vd-size-target-min) - var(--vd-size-control)) / 2);
  color: var(--vd-color-text-default);
  cursor: pointer;
}

.vd-switch__label--disabled {
  color: var(--vd-color-text-subtle);
  cursor: not-allowed;
}

/* Starts where the label text starts: past the track and the gap after it. */
.vd-switch__description {
  padding-inline-start: calc(var(--vd-size-control) * 2 + var(--vd-space-s));
  color: var(--vd-color-text-subtle);
}

/* The track: two controls wide, with a border that is still drawn in forced colours. */
.vd-switch__input {
  flex: none;
  box-sizing: border-box;
  inline-size: calc(var(--vd-size-control) * 2);
  block-size: var(--vd-size-control);
  margin: 0;
  border: var(--vd-border-width-default) solid var(--vd-color-border-strong);
  border-radius: var(--vd-radius-full);
  background-color: var(--vd-color-surface-raised);
  cursor: pointer;
  appearance: none;
}

/*
 * The thumb is a box of no size with a border half as wide as the thumb, so it is all border:
 * a background is replaced in forced colours and a border is not. It sits at the start of the
 * track when the switch is off and at the end when it is on, which is what tells the two apart
 * where the colour does not. The margin is logical, so the ends swap with the writing direction.
 */
.vd-switch__input::before {
  content: '';
  display: block;
  box-sizing: border-box;
  inline-size: 0;
  block-size: 0;
  margin-block-start: var(--vd-space-2xs);
  margin-inline-start: var(--vd-space-2xs);
  border: calc(var(--vd-size-control) / 2 - var(--vd-border-width-default) - var(--vd-space-2xs)) solid var(--vd-color-border-strong);
  border-radius: var(--vd-radius-full);
  transition: margin-inline-start var(--vd-duration-fast) var(--vd-easing-standard);
}

.vd-switch__input:checked {
  border-color: var(--vd-color-border-action);
  background-color: var(--vd-color-surface-action);
}

.vd-switch__input:checked::before {
  margin-inline-start: calc(var(--vd-size-control) + var(--vd-space-2xs));
  border-color: var(--vd-color-text-on-action);
}

/*
 * A switch that cannot be changed has a dashed track: a sign that does not rest on colour and
 * is kept in forced colours. It looks the same on and off but for where the thumb is.
 */
.vd-switch__input[aria-disabled='true'] {
  border-style: dashed;
  border-color: var(--vd-color-border-strong);
  background-color: var(--vd-color-surface-subtle);
  cursor: not-allowed;
}

.vd-switch__input[aria-disabled='true']::before {
  border-color: var(--vd-color-border-strong);
}

/*
 * In forced colours every colour above is replaced, and with it the disabled look. The system's
 * own colour for what is unavailable takes its place, on the track, the thumb and the label.
 */
@media (forced-colors: active) {
  .vd-switch__label--disabled {
    color: GrayText;
  }

  .vd-switch__input[aria-disabled='true'],
  .vd-switch__input[aria-disabled='true']::before {
    border-color: GrayText;
  }
}

@media (prefers-reduced-motion: reduce) {
  .vd-switch__input::before {
    transition: none;
  }
}
</style>
