<script setup lang="ts">
// Source code, shown to the letter. A line that is wider than the block scrolls inside it.
defineProps<{
  code: string
  /** What the code is, for assistive technology: `Source of the example Variants`. */
  label: string
}>()

const block = useTemplateRef<HTMLElement>('block')
const scrollable = useScrollable(block)
</script>

<template>
  <!-- A block that scrolls takes keyboard focus, so what is out of sight can be reached with the arrow keys. -->
  <pre
    ref="block"
    class="code-block"
    :tabindex="scrollable ? 0 : undefined"
    :role="scrollable ? 'region' : undefined"
    :aria-label="scrollable ? label : undefined"
  ><code>{{ code }}</code></pre>
</template>

<style scoped>
/* The typeface is the monospaced one of the system the page is read on: see `InlineText.vue`. */
.code-block {
  margin: 0;
  padding: var(--vd-space-m);
  overflow-x: auto;
  border: var(--vd-border-width-default) solid var(--vd-color-border-default);
  border-radius: var(--vd-radius-m);
  background-color: var(--vd-color-surface-subtle);
  font-family: ui-monospace, monospace;
  font-size: var(--vd-font-size-s);
  line-height: var(--vd-line-height-base);
  tab-size: 2;
}

.code-block code {
  font-family: inherit;
}
</style>
