<script setup lang="ts">
// A line of a write-up from `docs/`: bold, code and links, as `utils/markdown.ts` reads them.
const props = defineProps<{ text: string }>()

const runs = computed(() => parseInline(props.text))
</script>

<template>
  <template
    v-for="(run, index) in runs"
    :key="index"
  >
    <code
      v-if="run.code"
      class="prose-code"
    >{{ run.text }}</code>
    <strong v-else-if="run.strong">{{ run.text }}</strong>
    <a
      v-else-if="run.href"
      :href="run.href"
    >{{ run.text }}</a>
    <template v-else>
      {{ run.text }}
    </template>
  </template>
</template>

<style scoped>
/* As `InlineText.vue` sets code: the monospaced typeface of the system, at the size of the text it is in. */
.prose-code {
  padding-inline: var(--vd-space-xs);
  border-radius: var(--vd-radius-s);
  background-color: var(--vd-color-surface-subtle);
  font-family: ui-monospace, monospace;
  font-size: inherit;
  overflow-wrap: anywhere;
}
</style>
