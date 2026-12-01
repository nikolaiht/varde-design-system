<script setup lang="ts">
// A sentence of the registry, or of the site. In the registry, a name from code is written
// between backticks (`variant="primary"`), and here it is set as code, without them.
const props = defineProps<{ text: string }>()

/** The text in parts: every second one, counted from the first backtick, is code. */
const parts = computed(() => props.text.split('`').map((value, index) => ({ value, code: index % 2 === 1 })))
</script>

<template>
  <template
    v-for="(part, index) in parts"
    :key="index"
  >
    <code
      v-if="part.code"
      class="inline-code"
    >{{ part.value }}</code>
    <template v-else>
      {{ part.value }}
    </template>
  </template>
</template>

<style scoped>
/*
 * Code is set in the monospaced typeface of the system the page is read on. Varde has one
 * typeface, for text, and no token for another. The size is that of the text the code is in.
 */
.inline-code {
  padding-inline: var(--vd-space-xs);
  border-radius: var(--vd-radius-s);
  background-color: var(--vd-color-surface-subtle);
  font-family: ui-monospace, monospace;
  font-size: inherit;
  overflow-wrap: anywhere;
}
</style>
