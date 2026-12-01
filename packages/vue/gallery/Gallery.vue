<script setup lang="ts">
import { VdHeading, VdStack } from '@varde/vue'
import type { Component } from 'vue'

declare global {
  interface Window {
    /** The id of every example the gallery can show, as `<VdName>/<kebab-name>`, in alphabetical order. */
    __VD_EXAMPLES__: string[]
  }
}

const files = import.meta.glob<Component>('../src/components/*/examples/*.vue', { eager: true, import: 'default' })

/** `../src/components/VdButton/examples/as-link.vue` is the example `VdButton/as-link`. */
const examples = new Map(
  Object.entries(files)
    .map(([path, example]) => [path.replace(/^.*\/components\/([^/]+)\/examples\/([^/]+)\.vue$/, '$1/$2'), example] as const)
    .sort(([a], [b]) => a.localeCompare(b)),
)

window.__VD_EXAMPLES__ = [...examples.keys()]

const query = new URLSearchParams(location.search)

// `?theme=light` or `?theme=dark` forces that theme. Without it the page follows the system.
const theme = query.get('theme')
if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme

// `?example=VdButton/as-link` shows that one example and nothing else.
const id = query.get('example')
const example = id === null ? undefined : examples.get(id)

function hrefOf(exampleId: string): string {
  const search = new URLSearchParams(query)
  search.set('example', exampleId)
  // The slash is left readable. It needs no escaping in a query.
  return `?${search.toString().replaceAll('%2F', '/')}`
}
</script>

<template>
  <main class="gallery">
    <component
      :is="example"
      v-if="example"
    />
    <VdStack
      v-else
      gap="l"
    >
      <VdHeading :level="1">
        {{ id === null ? 'Eksempler' : `Fant ikke eksempelet ${id}` }}
      </VdHeading>
      <ul>
        <li
          v-for="exampleId in examples.keys()"
          :key="exampleId"
        >
          <a :href="hrefOf(exampleId)">{{ exampleId }}</a>
        </li>
      </ul>
    </VdStack>
  </main>
</template>

<style scoped>
/* Room around the example, so a focus ring drawn outside a component is inside the page. */
.gallery {
  padding: var(--vd-space-m);
}
</style>
