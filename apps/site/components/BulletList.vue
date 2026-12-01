<script setup lang="ts">
// A list of sentences, each set with `InlineText`.
defineProps<{ items: string[] }>()
</script>

<template>
  <ul class="bullet-list">
    <li
      v-for="item in items"
      :key="item"
    >
      <InlineText :text="item" />
    </li>
  </ul>
</template>

<style scoped>
/* The list is spaced by what it sits in. The base styles of Varde space and indent its items. */
.bullet-list {
  margin: 0;
}

.bullet-list ::marker {
  color: var(--vd-color-text-subtle);
}
</style>
