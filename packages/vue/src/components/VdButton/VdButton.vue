<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { splitAttrs } from '../../internal/attrs'
import VdIcon from '../../internal/VdIcon.vue'

export interface VdButtonProps {
  /** How much weight the action has: `primary` is the one main action of a view. Default: `secondary`. */
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  /** The size of the button. Default: `m`. */
  size?: 'm' | 'l'
  /** The type of the `<button>`. It is not used when `href` is set. Default: `button`. */
  type?: 'button' | 'submit' | 'reset'
  /** Where the button leads. With it the button is rendered as a link, `<a>`. */
  href?: string
  /**
   * The action is not available. The button keeps focus and stays in the tab order, so it can
   * still be found and read, but it does nothing. Default: `false`.
   */
  disabled?: boolean
  /** The action is under way. The button shows a spinner and does nothing until it is done. Default: `false`. */
  loading?: boolean
  /** What assistive technology is told while `loading` is set. Default: `Laster`. */
  loadingLabel?: string
}

// The root is a wrapper around the button and its status region. A `class` and a `style` from
// the caller go to the root, and everything else is put on the button by hand.
defineOptions({ inheritAttrs: false })

const {
  variant = 'secondary',
  size = 'm',
  type = 'button',
  href,
  disabled = false,
  loading = false,
  loadingLabel = 'Laster',
} = defineProps<VdButtonProps>()

const emit = defineEmits<{
  /** The button was activated, by pointer or by keyboard. Not emitted while disabled or loading. */
  click: [event: MouseEvent]
}>()

defineSlots<{
  /** The label of the button: its text, and an icon if it has one. */
  default?(): unknown
}>()

const control = useTemplateRef<HTMLElement>('control')

defineExpose({
  /** Moves keyboard focus to the button, or to the link when `href` is set. */
  focus: (): void => control.value?.focus(),
})

const isLink = computed(() => href !== undefined)
const isInert = computed(() => disabled || loading)

const rootAttrs = computed(() => {
  const state = {
    'aria-disabled': isInert.value ? ('true' as const) : undefined,
    'aria-busy': loading ? ('true' as const) : undefined,
  }
  if (!isLink.value) return { type, ...state }
  // A link that leads nowhere is not a link to the browser, so it is given the role and a
  // place in the tab order by hand.
  if (isInert.value) return { role: 'link', tabindex: 0, ...state }
  return { href, ...state }
})

function onClick(event: MouseEvent): void {
  if (isInert.value) {
    // Stops a submit or a reset, and stops the click on its way up, so a listener for the
    // bubbling click on an element around the button is not called. A listener in the capture
    // phase on such an element has already run.
    event.preventDefault()
    event.stopPropagation()
    return
  }
  emit('click', event)
}
</script>

<template>
  <!--
    The one root. It takes the button's place in whatever lays the button out, and holds the
    button and its live region, so the component can be hidden, shown and measured as one element.
  -->
  <span
    class="vd-button-root"
    :class="splitAttrs($attrs).root.class"
    :style="splitAttrs($attrs).root.style"
  >
    <component
      :is="isLink ? 'a' : 'button'"
      ref="control"
      class="vd-button vd-focusable"
      :class="[`vd-button--variant-${variant}`, `vd-button--size-${size}`]"
      v-bind="{ ...splitAttrs($attrs).control, ...rootAttrs }"
      @click="onClick"
    >
      <VdIcon
        v-if="loading"
        name="spinner"
        class="vd-button__spinner"
      />
      <!-- An element of its own, so the label can be told to shrink and wrap when the button has less room than its longest word. -->
      <span class="vd-button__label"><slot /></span>
      <!-- Part of the button's name, so whoever moves focus to it is told why it does nothing. -->
      <span
        v-if="loading"
        class="vd-visually-hidden"
      >{{ loadingLabel }}</span>
    </component>
    <!--
      The live region. It is outside the button, because what is inside a button is presentational
      to assistive technology. It is always in the page and is filled when loading starts, and it
      stays beside the button, so it is inside whatever dialog the button is in.
    -->
    <span
      class="vd-visually-hidden"
      role="status"
    >{{ loading ? loadingLabel : '' }}</span>
  </span>
</template>

<style scoped>
/*
 * The root is the button's box to whatever lays it out: as wide and as tall as the button, with
 * no margin, never wider than what it sits in, and with the button's text baseline. When a
 * layout stretches the root, the button fills it. The status region is positioned against the
 * root and clipped, so it takes no room in it.
 */
.vd-button-root {
  position: relative;
  display: inline-flex;
  max-inline-size: 100%;
  margin: 0;
}

.vd-button {
  /* Holds the visually hidden loading label, which is positioned. */
  position: relative;
  display: inline-flex;
  /* Fills the root, and may be narrower than its longest word, so the root's limit is the button's. */
  flex: 1 1 auto;
  min-inline-size: 0;
  align-items: center;
  justify-content: center;
  gap: var(--vd-space-s);
  box-sizing: border-box;
  min-block-size: var(--vd-size-target-min);
  margin: 0;
  /* Every variant has a border, drawn or not, so the shape is still there in forced colours. */
  border: var(--vd-border-width-default) solid transparent;
  border-radius: var(--vd-radius-m);
  font-family: inherit;
  font-weight: var(--vd-font-weight-medium);
  line-height: var(--vd-line-height-base);
  text-align: center;
  text-decoration-line: none;
  /*
   * The button is never wider than what it sits in, and a word that is wider than the room that
   * leaves is broken. `break-word` breaks a word only once it is alone on a line that is too
   * short, and does not lower the width the button asks for: buttons that share a row keep
   * their labels whole, and the row is what gives way. The label is not hyphenated: a place to
   * hyphenate is a place to wrap, which would lower that width and let the row break the labels.
   * That is stated, not left to the default, so it holds inside a card, an alert or a dialog too,
   * which hyphenate their content.
   */
  max-inline-size: 100%;
  hyphens: manual;
  overflow-wrap: break-word;
  cursor: pointer;
  transition: background-color var(--vd-duration-fast) var(--vd-easing-standard);
}

/* Allowed to be narrower than its longest word, which is what lets that word break inside a button that is held to the width of its container. */
.vd-button__label {
  min-inline-size: 0;
}

.vd-button--size-m {
  padding: var(--vd-space-xs) var(--vd-space-m);
  font-size: var(--vd-font-size-m);
}

.vd-button--size-l {
  padding: calc(var(--vd-space-s) + var(--vd-space-xs)) var(--vd-space-l);
  font-size: var(--vd-font-size-l);
}

.vd-button--variant-primary {
  background-color: var(--vd-color-surface-action);
  color: var(--vd-color-text-on-action);
}

.vd-button--variant-primary:not([aria-disabled='true']):hover {
  background-color: var(--vd-color-surface-action-hover);
}

.vd-button--variant-primary:not([aria-disabled='true']):active {
  background-color: var(--vd-color-surface-action-active);
}

.vd-button--variant-danger {
  background-color: var(--vd-color-surface-danger);
  color: var(--vd-color-text-on-danger);
}

.vd-button--variant-danger:not([aria-disabled='true']):hover {
  background-color: var(--vd-color-surface-danger-hover);
}

/*
 * The two unfilled variants keep the surface they sit on, which is one of the three neutral
 * surfaces the action text colour is tested for contrast against. Under the pointer the
 * secondary button's outline thickens and the ghost button's text is underlined.
 */
.vd-button--variant-secondary {
  border-color: var(--vd-color-border-action);
  background-color: transparent;
  color: var(--vd-color-text-action);
}

.vd-button--variant-secondary:not([aria-disabled='true']):hover {
  box-shadow: inset 0 0 0 var(--vd-border-width-default) currentColor;
}

.vd-button--variant-ghost {
  background-color: transparent;
  color: var(--vd-color-text-action);
}

.vd-button--variant-ghost:not([aria-disabled='true']):hover {
  text-decoration-line: underline;
  text-decoration-thickness: var(--vd-border-width-strong);
  text-underline-offset: var(--vd-space-2xs);
}

/*
 * Disabled looks the same in every variant: still readable, plainly not an action. The dashed
 * border is a sign that does not rest on colour and is kept in forced colours. It is drawn in
 * every variant, the ghost button's too, so the dashes are there to see. A loading button is
 * not marked this way: it has its spinner and its label.
 */
.vd-button[aria-disabled='true']:not([aria-busy='true']) {
  border-style: dashed;
  border-color: var(--vd-color-border-strong);
  background-color: var(--vd-color-surface-subtle);
  color: var(--vd-color-text-subtle);
  cursor: not-allowed;
}

/* Loading keeps the look of its variant: the action is the same one, and it is under way. */
.vd-button[aria-busy='true'] {
  cursor: progress;
}

/*
 * In forced colours every colour above is replaced, and with it the disabled look. The system's
 * own colour for what is unavailable takes its place, for disabled and loading alike. The
 * second selector is there to match the specificity of the disabled rule above.
 */
@media (forced-colors: active) {
  .vd-button[aria-disabled='true'],
  .vd-button[aria-disabled='true']:not([aria-busy='true']) {
    border-color: GrayText;
    color: GrayText;
  }
}

.vd-button__spinner {
  animation: vd-button-spin 1s linear infinite;
}

/* With reduced motion the spinner is still shown, and stands still. */
@media (prefers-reduced-motion: reduce) {
  .vd-button {
    transition: none;
  }

  .vd-button__spinner {
    animation: none;
  }
}

@keyframes vd-button-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
