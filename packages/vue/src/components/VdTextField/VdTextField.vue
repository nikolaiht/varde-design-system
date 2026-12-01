<script setup lang="ts">
import { useAttrs, useTemplateRef } from 'vue'
import { splitAttrs } from '../../internal/attrs'
import { describedBy, useFieldIds } from '../../internal/field-ids'
import VdIcon from '../../internal/VdIcon.vue'

export interface VdTextFieldProps {
  /** The visible label, which also names the input for assistive technology. */
  label: string
  /** Help text shown between the label and the input, and read out with the input. */
  description?: string
  /** What is wrong with the value. When set, the field is marked invalid and the message is shown below the input. */
  error?: string
  /** The type of the `<input>`. Default: `text`. With `email` or `url`, set `novalidate` on the form: the browser otherwise validates the value itself. */
  type?: 'text' | 'email' | 'tel' | 'password' | 'search' | 'url'
  /** The field must be filled in. Said in text after the label and to assistive technology. Default: `false`. */
  required?: boolean
  /** The text shown in parentheses after the label when `required` is set. Default: `må fylles ut`. */
  requiredText?: string
  /** What assistive technology is told before the error message, followed by a colon. Default: `Feil`. */
  errorPrefix?: string
  /** The field cannot be used. It is skipped by Tab and left out of form submission. Default: `false`. */
  disabled?: boolean
  /** The name the value is submitted under. */
  name?: string
  /** The `autocomplete` hint for the browser, for example `email` or `nickname`. */
  autocomplete?: string
}

// The root is a wrapper. A `class` and a `style` from the caller go to the root, and everything
// else is meant for the input.
defineOptions({ inheritAttrs: false })

const {
  label,
  description,
  error,
  type = 'text',
  required = false,
  requiredText = 'må fylles ut',
  errorPrefix = 'Feil',
  disabled = false,
  name,
  autocomplete,
} = defineProps<VdTextFieldProps>()

/** The value of the input. */
const model = defineModel<string>({ default: '' })

const input = useTemplateRef<HTMLInputElement>('input')

defineExpose({
  /** Moves keyboard focus to the input. */
  focus: (): void => input.value?.focus(),
})

const attrs = useAttrs()

// An id the caller passes is the input's id: it is what a link in an error summary points at.
const { inputId, descriptionId, errorId } = useFieldIds(typeof attrs.id === 'string' ? attrs.id : undefined)

/** What the caller already describes the input by comes first, then the description, then the error. */
function describedByIds(): string | undefined {
  const fromCaller = typeof attrs['aria-describedby'] === 'string' ? attrs['aria-describedby'].split(/\s+/) : []
  return describedBy([...fromCaller, description && descriptionId, error && errorId])
}
</script>

<template>
  <div
    class="vd-text-field"
    :class="splitAttrs($attrs).root.class"
    :style="splitAttrs($attrs).root.style"
  >
    <label
      class="vd-text-field__label"
      :for="inputId"
    >
      {{ label }}
      <span
        v-if="required"
        class="vd-text-field__required"
      >({{ requiredText }})</span>
    </label>
    <div
      v-if="description"
      :id="descriptionId"
      class="vd-text-field__description"
    >
      {{ description }}
    </div>
    <!-- Native `disabled`, unlike VdButton: a disabled text input has nothing to find by focusing it, and it stays out of form submission. -->
    <input
      v-bind="splitAttrs($attrs).control"
      :id="inputId"
      ref="input"
      v-model="model"
      class="vd-text-field__input vd-focusable"
      :class="{ 'vd-text-field__input--invalid': error }"
      :type="type"
      :name="name"
      :autocomplete="autocomplete"
      :disabled="disabled"
      :aria-required="required ? 'true' : undefined"
      :aria-invalid="error ? 'true' : undefined"
      :aria-describedby="describedByIds()"
    >
    <!--
      The live region. It is in the page before there is an error, so an error that comes later
      is read out. It is polite: the message waits for what is being read to finish. It is atomic:
      when the message changes, the prefix is read with it.
    -->
    <div
      :id="errorId"
      class="vd-text-field__error-region"
      aria-live="polite"
      aria-atomic="true"
    >
      <div
        v-if="error"
        class="vd-text-field__error"
      >
        <VdIcon name="danger" />
        <span class="vd-text-field__error-text"><span class="vd-visually-hidden">{{ errorPrefix }}: </span>{{ error }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
/*
 * The space between the parts is a margin on each part after the first, not a gap: the error
 * region is always there, and while it is empty it must not take up room.
 */
.vd-text-field {
  display: flex;
  flex-direction: column;
  /*
   * A word that is wider than the space it has is hyphenated, by the rules of the language the
   * page states in `lang`. Where the browser has no rules for that language, or a part still
   * does not fit, the word is broken where it must be, not left to stick out.
   */
  hyphens: auto;
  overflow-wrap: break-word;
}

.vd-text-field__description,
.vd-text-field__input {
  margin-block-start: var(--vd-space-xs);
}

/*
 * The message starts below where the input's focus ring ends: the ring is drawn outside the
 * input, its width at its offset, and the message keeps a little more than that away.
 */
.vd-text-field__error {
  margin-block-start: calc(var(--vd-focus-ring-width) + var(--vd-focus-ring-offset) + var(--vd-space-2xs));
}

.vd-text-field__label {
  color: var(--vd-color-text-default);
  font-weight: var(--vd-font-weight-medium);
}

.vd-text-field__required {
  color: var(--vd-color-text-subtle);
  font-weight: var(--vd-font-weight-regular);
}

.vd-text-field__description {
  color: var(--vd-color-text-subtle);
}

.vd-text-field__input {
  box-sizing: border-box;
  inline-size: 100%;
  min-block-size: var(--vd-size-target-min);
  margin-inline: 0;
  margin-block-end: 0;
  padding: var(--vd-space-xs) var(--vd-space-s);
  border: var(--vd-border-width-default) solid var(--vd-color-border-strong);
  border-radius: var(--vd-radius-m);
  background-color: var(--vd-color-surface-raised);
  color: var(--vd-color-text-default);
  font-family: inherit;
  font-size: var(--vd-font-size-m);
  line-height: var(--vd-line-height-base);
}

/*
 * The wider border is what tells an error from a plain field where the colour does not. The
 * padding gives up what the border gains, so the text in the input stays where it was.
 */
.vd-text-field__input--invalid {
  --vd-text-field-border-gain: calc(var(--vd-border-width-strong) - var(--vd-border-width-default));

  padding: calc(var(--vd-space-xs) - var(--vd-text-field-border-gain))
    calc(var(--vd-space-s) - var(--vd-text-field-border-gain));
  border-width: var(--vd-border-width-strong);
  border-color: var(--vd-color-border-danger);
}

/*
 * The dashed border tells a disabled field from one in use without colour, and it is kept in
 * forced colours, where the browser also gives a disabled input the system's grey.
 */
.vd-text-field__input:disabled {
  border-style: dashed;
  background-color: var(--vd-color-surface-subtle);
  color: var(--vd-color-text-subtle);
  cursor: not-allowed;
}

/* May be narrower than its longest word, so that word breaks beside the icon and does not stick out of the field. */
.vd-text-field__error-text {
  min-inline-size: 0;
}

.vd-text-field__error {
  /* Holds the visually hidden error prefix, which is positioned. */
  position: relative;
  display: flex;
  align-items: start;
  gap: var(--vd-space-xs);
  color: var(--vd-color-text-danger);
}
</style>
