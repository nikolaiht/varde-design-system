<script setup lang="ts">
import type { SpaceSize } from '@varde/tokens'
import { computed } from 'vue'

export interface VdStackProps {
  /** The element to render, for example `ul`, `section` or `nav`. Default: `div`. */
  as?: string
  /** Whether the children are laid out top to bottom or side by side. Default: `vertical`. */
  direction?: 'vertical' | 'horizontal'
  /** The space between the children, as a size on the spacing scale: `m` is `space-m`. Default: `m`. */
  gap?: SpaceSize
  /** How the children are placed across the direction of the stack. Default: `stretch`. */
  align?: 'start' | 'center' | 'end' | 'stretch' | 'baseline'
  /** How the children are distributed along the direction of the stack. Default: `start`. */
  justify?: 'start' | 'center' | 'end' | 'between'
  /** Whether children that do not fit continue on a new line. Default: `false`. */
  wrap?: boolean
}

const {
  as = 'div',
  direction = 'vertical',
  gap = 'm',
  align = 'stretch',
  justify = 'start',
  wrap = false,
} = defineProps<VdStackProps>()

defineSlots<{
  /** The children the stack lays out. Each direct child is one item. */
  default?(): unknown
}>()

// A stack rendered as a list has its markers removed, and states the list role outright.
const role = computed(() => (as === 'ul' || as === 'ol' ? 'list' : undefined))
</script>

<template>
  <component
    :is="as"
    class="vd-stack"
    :class="[
      `vd-stack--${direction}`,
      `vd-stack--gap-${gap}`,
      `vd-stack--align-${align}`,
      `vd-stack--justify-${justify}`,
      { 'vd-stack--wrap': wrap },
    ]"
    :role="role"
  >
    <slot />
  </component>
</template>

<!--
  Not scoped: the scope attribute would add to the specificity this rule is written to have.
-->
<style>
/*
 * The stack sets the space between its children, so the gap asked for is the gap there is: a
 * child's default margin (a paragraph's, a list item's) would add to it.
 *
 * The specificity is 0-0-3, by way of three type selectors no child can match. That is above
 * the element selectors of the base stylesheet, which give list items a margin, and below any
 * class. So a child's own class always wins, whatever order the stylesheets load in: a child
 * can still push itself away with `margin-inline-start: auto`.
 */
:where(.vd-stack) > :not(html):not(head):not(body) {
  margin: 0;
}
</style>

<style scoped>
/* The resets are for a stack that is rendered as a list. */
.vd-stack {
  display: flex;
  margin: 0;
  padding: 0;
  list-style: none;
}

.vd-stack--vertical {
  flex-direction: column;
}

.vd-stack--horizontal {
  flex-direction: row;
}

.vd-stack--wrap {
  flex-wrap: wrap;
}

.vd-stack--gap-2xs {
  gap: var(--vd-space-2xs);
}

.vd-stack--gap-xs {
  gap: var(--vd-space-xs);
}

.vd-stack--gap-s {
  gap: var(--vd-space-s);
}

.vd-stack--gap-m {
  gap: var(--vd-space-m);
}

.vd-stack--gap-l {
  gap: var(--vd-space-l);
}

.vd-stack--gap-xl {
  gap: var(--vd-space-xl);
}

.vd-stack--gap-2xl {
  gap: var(--vd-space-2xl);
}

.vd-stack--gap-3xl {
  gap: var(--vd-space-3xl);
}

.vd-stack--align-start {
  align-items: start;
}

.vd-stack--align-center {
  align-items: center;
}

.vd-stack--align-end {
  align-items: end;
}

.vd-stack--align-stretch {
  align-items: stretch;
}

.vd-stack--align-baseline {
  align-items: baseline;
}

.vd-stack--justify-start {
  justify-content: start;
}

.vd-stack--justify-center {
  justify-content: center;
}

.vd-stack--justify-end {
  justify-content: end;
}

.vd-stack--justify-between {
  justify-content: space-between;
}
</style>
