<script setup lang="ts">
import { computed } from 'vue'
import VdIcon from '../../internal/VdIcon.vue'

export interface VdAlertProps {
  /** What kind of message it is. It sets the icon, the tone label and the colours. Default: `info`. */
  tone?: 'info' | 'success' | 'warning' | 'danger'
  /**
   * Whether assistive technology reads the message out when it appears: `polite` waits for what
   * is being read to finish (`role="status"`), `assertive` interrupts it (`role="alert"`). Keep
   * an announced alert mounted and switch `open`: the message is then put into a live region
   * that is already in the page. A `v-if` on the alert inserts the region and the message
   * together. Default: `off`.
   */
  announce?: 'off' | 'polite' | 'assertive'
  /**
   * Whether the alert is shown. It is how an announced alert is shown and hidden: while it is
   * `false` the alert stays in the page, empty and taking no room, ready to announce its
   * message when it is set to `true`. Default: `true`.
   */
  open?: boolean
  /** A short summary in bold above the message. It is a paragraph, not a heading. */
  title?: string
  /**
   * What assistive technology is told before the content, followed by a colon. Default, by
   * tone: `Informasjon`, `Vellykket`, `Advarsel`, `Feil`.
   */
  toneLabel?: string
}

const { tone = 'info', announce = 'off', open = true, title, toneLabel } = defineProps<VdAlertProps>()

defineSlots<{
  /** The message. */
  default?(): unknown
  /** Buttons or links that act on the message, shown below it. */
  actions?(): unknown
}>()

const TONE_LABELS = { info: 'Informasjon', success: 'Vellykket', warning: 'Advarsel', danger: 'Feil' } as const
const ROLES = { off: undefined, polite: 'status', assertive: 'alert' } as const

const label = computed(() => toneLabel ?? TONE_LABELS[tone])
</script>

<template>
  <!--
    The root carries the live-region role and nothing else, and it is always rendered. While the
    alert is closed it is empty. The box with the surface, the border and the icon is put into it
    when the alert opens, and that change, in an element already in the page, is what is read out.
  -->
  <div
    class="vd-alert"
    :class="{ 'vd-alert--closed': !open }"
    :role="ROLES[announce]"
  >
    <div
      v-if="open"
      class="vd-alert__box"
      :class="`vd-alert__box--${tone}`"
    >
      <VdIcon :name="tone" />
      <div class="vd-alert__content">
        <span class="vd-visually-hidden">{{ label }}: </span>
        <p
          v-if="title"
          class="vd-alert__title"
        >
          {{ title }}
        </p>
        <div
          v-if="$slots.default"
          class="vd-alert__message"
        >
          <slot />
        </div>
        <div
          v-if="$slots.actions"
          class="vd-alert__actions"
        >
          <slot name="actions" />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
/*
 * A closed alert is taken out of the flow, so it is not an item of a stack or a flex container
 * around it and adds no gap there. It is not hidden with `display`: the live region has to stay
 * in the accessibility tree for the message it gets later to be read out.
 */
.vd-alert--closed {
  position: absolute;
}

/*
 * The tone is carried by the icon and the tone label as well as by the colours. The border is a
 * real border, not only a surface: a background is replaced in forced colours and a border is
 * still drawn, so the extent of the alert is kept there.
 */
.vd-alert__box {
  display: flex;
  align-items: start;
  gap: var(--vd-space-s);
  padding: var(--vd-space-m);
  border: var(--vd-border-width-default) solid var(--vd-color-border-default);
  border-radius: var(--vd-radius-m);
  color: var(--vd-color-text-default);
  /*
   * A word that is wider than the space it has is hyphenated, by the rules of the language the
   * page states in `lang`. Where the browser has no rules for that language, or a part still
   * does not fit, the word is broken where it must be, not left to stick out.
   */
  hyphens: auto;
  overflow-wrap: break-word;
}

.vd-alert__box--info {
  border-color: var(--vd-color-border-info);
  background-color: var(--vd-color-surface-info-subtle);
}

.vd-alert__box--success {
  border-color: var(--vd-color-border-success);
  background-color: var(--vd-color-surface-success-subtle);
}

.vd-alert__box--warning {
  border-color: var(--vd-color-border-warning);
  background-color: var(--vd-color-surface-warning-subtle);
}

.vd-alert__box--danger {
  border-color: var(--vd-color-border-danger);
  background-color: var(--vd-color-surface-danger-subtle);
}

.vd-alert__content {
  /* Holds the visually hidden tone label, which is positioned. */
  position: relative;
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--vd-space-xs);
  min-inline-size: 0;
}

.vd-alert__title {
  margin: 0;
  font-weight: var(--vd-font-weight-bold);
}

.vd-alert__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--vd-space-s);
  margin-block-start: var(--vd-space-xs);
}
</style>
