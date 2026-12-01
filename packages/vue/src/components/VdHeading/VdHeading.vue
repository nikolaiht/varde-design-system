<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'

/**
 * A heading. A word in it that does not fit on a line is hyphenated, and hyphenation follows the
 * language of the page: set `lang` on the document (`<html lang="nb">`) or on an element around
 * the heading. Without a language the browser can hyphenate in, the word is broken where it must be.
 */
export interface VdHeadingProps {
  /** The heading level, which is the element: 1 is `<h1>`. It places the heading in the outline of the page. */
  level: 1 | 2 | 3 | 4 | 5 | 6
  /**
   * The size of the text, chosen apart from the level: `xl` is `font-size-xl`. When left out it
   * follows the level: `3xl` for 1, `2xl` for 2, `xl` for 3, `l` for 4, and `m` for 5 and 6.
   */
  size?: 'm' | 'l' | 'xl' | '2xl' | '3xl'
}

const SIZE_OF_LEVEL = { 1: '3xl', 2: '2xl', 3: 'xl', 4: 'l', 5: 'm', 6: 'm' } as const

const { level, size } = defineProps<VdHeadingProps>()

defineSlots<{
  /** The text of the heading. */
  default?(): unknown
}>()

const shownSize = computed(() => size ?? SIZE_OF_LEVEL[level])

const heading = useTemplateRef<HTMLHeadingElement>('heading')

// A heading is not a control: it takes no focus from the keyboard or the pointer, and it is no
// stop for the Tab key. It can only be given focus from script, and an element takes that only
// with a `tabindex`. So it has one for as long as it holds the focus it was given, and no longer.
let madeFocusable = false

defineExpose({
  /**
   * Moves keyboard focus to the heading, for when the content under it has replaced what the
   * user was working in: a screen reader reads the heading, and the Tab key goes on from it.
   * The heading is no stop for the Tab key, before or after.
   */
  focus: (): void => {
    const element = heading.value
    if (!element) return
    // A `tabindex` the caller has set is theirs, and stays.
    if (!element.hasAttribute('tabindex')) {
      element.setAttribute('tabindex', '-1')
      madeFocusable = true
    }
    element.focus()
  },
})

// A window that loses focus sends `blur` too, with the heading still the active element, and
// gives the focus back when the window has it again: the heading has not lost it.
function onBlur(): void {
  if (!madeFocusable || document.activeElement === heading.value) return
  heading.value?.removeAttribute('tabindex')
  madeFocusable = false
}
</script>

<template>
  <component
    :is="`h${level}`"
    ref="heading"
    class="vd-heading vd-focusable"
    :class="`vd-heading--size-${shownSize}`"
    @blur="onBlur"
  >
    <slot />
  </component>
</template>

<style scoped>
.vd-heading {
  margin: 0;
  font-weight: var(--vd-font-weight-bold);
  line-height: var(--vd-line-height-tight);
  /*
   * A word that is wider than the space it has is hyphenated, by the rules of the language the
   * page states in `lang`. Where the browser has no rules for that language, or a part still
   * does not fit, the word is broken where it must be, not left to stick out.
   */
  hyphens: auto;
  overflow-wrap: break-word;
}

.vd-heading--size-m {
  font-size: var(--vd-font-size-m);
}

.vd-heading--size-l {
  font-size: var(--vd-font-size-l);
}

.vd-heading--size-xl {
  font-size: var(--vd-font-size-xl);
}

.vd-heading--size-2xl {
  font-size: var(--vd-font-size-2xl);
}

.vd-heading--size-3xl {
  font-size: var(--vd-font-size-3xl);
}
</style>
