<script setup lang="ts">
import { useTemplateRef, warn } from 'vue'
import VdHeading from '../VdHeading/VdHeading.vue'

export type VdCardProps = {
  /** The element the card is: `li` for a card that is an item of a list. Default: `div`. */
  as?: 'div' | 'article' | 'section' | 'li'
  /** The surface of the card: `raised` stands out from the page, `subtle` is set back from it. Default: `raised`. */
  surface?: 'raised' | 'subtle'
} & (
  | {
      /** The heading of the card, shown above the content. */
      heading: string
      /** The level of the heading, which places it in the outline of the page. It is needed when `heading` is set. */
      headingLevel: 2 | 3 | 4 | 5 | 6
      /**
       * Where the card leads. With it the heading text is a link, the only one the card adds,
       * and a click anywhere on the card follows it. It can only be set together with `heading`.
       * Interactive content in a linked card belongs in the `footer` slot, and text in a linked
       * card cannot be selected with the pointer.
       */
      href?: string
    }
  | { heading?: undefined; headingLevel?: undefined; href?: undefined }
)

const { as = 'div', surface = 'raised', heading, headingLevel, href } = defineProps<VdCardProps>()

defineSlots<{
  /**
   * The content of the card. In a linked card the link's area lies over it, so interactive
   * content belongs in the `footer` slot, and the text here cannot be selected with the pointer.
   */
  default?(): unknown
  /** What closes the card, such as buttons. In a linked card each element in it takes its own clicks. */
  footer?(): unknown
}>()

const headingOfCard = useTemplateRef<InstanceType<typeof VdHeading>>('headingOfCard')

defineExpose({
  /**
   * Moves keyboard focus to the heading of the card, for when an action in the card has removed
   * or replaced the control that had focus: a screen reader reads the heading, and the Tab key
   * goes on from it. The heading is no stop for the Tab key, before or after. A card with no
   * `heading` has nothing to give focus to: the call does nothing there, and warns in development.
   */
  focus: (): void => {
    if (heading === undefined) {
      warn('VdCard: `focus()` was called on a card with no `heading`, so no focus was moved. Give the card a `heading` and a `headingLevel`.')
      return
    }
    // The heading does it, as a heading on its own does: it can hold focus only while it has it.
    headingOfCard.value?.focus()
  },
})
</script>

<template>
  <component
    :is="as"
    class="vd-card"
    :class="`vd-card--surface-${surface}`"
  >
    <VdHeading
      v-if="heading !== undefined && headingLevel !== undefined"
      ref="headingOfCard"
      :level="headingLevel"
      size="l"
    >
      <a
        v-if="href !== undefined"
        class="vd-card__link vd-focusable"
        :href="href"
      >{{ heading }}</a>
      <template v-else>
        {{ heading }}
      </template>
    </VdHeading>
    <div
      v-if="$slots.default"
      class="vd-card__body"
    >
      <slot />
    </div>
    <div
      v-if="$slots.footer"
      class="vd-card__footer"
    >
      <slot name="footer" />
    </div>
  </component>
</template>

<style scoped>
/*
 * The border is a real border, not only a surface: a background is replaced in forced colours
 * and a border is still drawn, so the extent of the card is kept there.
 */
.vd-card {
  /* Holds the stretched area of the heading link. */
  position: relative;
  display: flex;
  flex-direction: column;
  gap: var(--vd-space-s);
  box-sizing: border-box;
  padding: var(--vd-space-l);
  border: var(--vd-border-width-default) solid var(--vd-color-border-default);
  border-radius: var(--vd-radius-l);
  color: var(--vd-color-text-default);
  /*
   * A word that is wider than the space it has is hyphenated, by the rules of the language the
   * page states in `lang`. Where the browser has no rules for that language, or a part still
   * does not fit, the word is broken where it must be, not left to stick out.
   */
  hyphens: auto;
  overflow-wrap: break-word;
}

.vd-card--surface-raised {
  background-color: var(--vd-color-surface-raised);
}

.vd-card--surface-subtle {
  background-color: var(--vd-color-surface-subtle);
}

/*
 * The link stretches over the whole card: its pseudo-element is placed against the card, the
 * nearest positioned element, so a click anywhere on the card is a click on the link. The link
 * itself still holds only the heading text, which is its name.
 */
.vd-card__link::after {
  position: absolute;
  inset: 0;
  content: '';
}

/*
 * Positioned, and after the link in the document, so it is drawn above the stretched area. Only
 * the elements in it take clicks: the row itself lets them through, so the empty space beside a
 * button still belongs to the link.
 */
.vd-card__footer {
  position: relative;
  pointer-events: none;
}

.vd-card__footer > :deep(*) {
  pointer-events: auto;
}

/*
 * When the link has keyboard focus the ring goes around the card, which is what the link covers.
 * It is drawn outside the card, on the surface around it, in the shared focus style. Only where
 * the card can be matched from its focused link does the link give up its own ring.
 */
@supports selector(:has(a)) {
  .vd-card:has(.vd-card__link:focus-visible) {
    outline: var(--vd-focus-ring-width) solid var(--vd-color-border-focus);
    outline-offset: var(--vd-focus-ring-offset);
  }

  .vd-card__link:focus-visible {
    outline: none;
  }
}
</style>
