import type { Component } from 'vue'

/**
 * The example files of the components, as they are in `@varde/vue`: the same files the registry
 * holds the source of, and the gallery checks. Each is loaded when it is shown.
 */
const files = import.meta.glob<Component>('../../../packages/vue/src/components/*/examples/*.vue', { import: 'default' })

/** `…/components/VdButton/examples/as-link.vue` is the example `VdButton/as-link`. */
const loaders = new Map(
  Object.entries(files).map(([path, load]) => [path.replace(/^.*\/components\/([^/]+)\/examples\/([^/]+)\.vue$/, '$1/$2'), load] as const),
)

/** What loads the example `<VdName>/<file>`, or `undefined` when there is no such example. */
export function exampleLoader(id: string): (() => Promise<Component>) | undefined {
  return loaders.get(id)
}
