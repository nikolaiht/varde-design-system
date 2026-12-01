<script setup lang="ts">
export interface VdTextProps {
  /** The element to render. It says what the text is. */
  as?: 'p' | 'span' | 'div' | 'strong' | 'small'
  /**
   * The size of the text: `m` is `font-size-m`. Default: inherits. Left out, the text has the
   * size of what it sits in, or the element's own (`small` is smaller than its parent).
   */
  size?: 's' | 'm' | 'l'
  /**
   * The colour of the text, by what it is for. Default: inherits. Left out, the text has the
   * colour of what it sits in.
   */
  tone?: 'default' | 'subtle' | 'danger' | 'success' | 'warning'
  /**
   * The weight of the text. Default: inherits. Left out, the text has the weight of what it
   * sits in, or the element's own (`strong` is bold).
   */
  weight?: 'regular' | 'medium' | 'bold'
}

const { as = 'p', size, tone, weight } = defineProps<VdTextProps>()

defineSlots<{
  /** The text, and any inline elements in it. */
  default?(): unknown
}>()
</script>

<template>
  <component
    :is="as"
    class="vd-text"
    :class="[
      size && `vd-text--size-${size}`,
      tone && `vd-text--tone-${tone}`,
      weight && `vd-text--weight-${weight}`,
    ]"
  >
    <slot />
  </component>
</template>

<style scoped>
/* Only what is asked for is set. Size, colour, weight and line height are otherwise inherited. */
.vd-text {
  margin: 0;
  /*
   * A word that is wider than the space it has is hyphenated, by the rules of the language the
   * page states in `lang`. Where the browser has no rules for that language, or a part still
   * does not fit, the word is broken where it must be, not left to stick out.
   */
  hyphens: auto;
  overflow-wrap: break-word;
}

.vd-text--size-s {
  font-size: var(--vd-font-size-s);
}

.vd-text--size-m {
  font-size: var(--vd-font-size-m);
}

.vd-text--size-l {
  font-size: var(--vd-font-size-l);
}

.vd-text--tone-default {
  color: var(--vd-color-text-default);
}

.vd-text--tone-subtle {
  color: var(--vd-color-text-subtle);
}

.vd-text--tone-danger {
  color: var(--vd-color-text-danger);
}

.vd-text--tone-success {
  color: var(--vd-color-text-success);
}

.vd-text--tone-warning {
  color: var(--vd-color-text-warning);
}

.vd-text--weight-regular {
  font-weight: var(--vd-font-weight-regular);
}

.vd-text--weight-medium {
  font-weight: var(--vd-font-weight-medium);
}

.vd-text--weight-bold {
  font-weight: var(--vd-font-weight-bold);
}
</style>
