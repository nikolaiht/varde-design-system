import type { Registry, RegistryComponent } from '@varde/agent'
import registryJson from '@varde/agent/registry.json'

/**
 * The registry of the components, as `@varde/agent` builds it from their sources. Everything the
 * site says about a component is read from here, so the site, the lookup tools and the guardrails
 * cannot say different things. The build of `@varde/agent` writes the file from its schema, and
 * `nuxt.config.ts` reads it through `loadRegistry`, which checks it against that schema.
 */
export const registry = registryJson as unknown as Registry

/** The record of one component, by its name, or `undefined` when the registry has none. */
export function componentByName(name: string): RegistryComponent | undefined {
  return registry.components.find((component) => component.name === name)
}
