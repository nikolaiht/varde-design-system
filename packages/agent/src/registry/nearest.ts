import { editDistance } from '../tokens/tokens.ts'
import type { RegistryComponent } from './schema.ts'

// What is said when a component is asked for by a name that no component has.

/** `a`, `a and b`, `a, b and c`. */
function listed(items: string[]): string {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`
}

/**
 * That there is no component called `name`, and the three components whose names are nearest to
 * it by edit distance, nearest first, whatever the case of the letters.
 */
export function noSuchComponent(components: RegistryComponent[], name: string): string {
  const nearest = components
    .map((candidate) => ({ name: candidate.name, distance: editDistance(name.toLowerCase(), candidate.name.toLowerCase()) }))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 3)
  return `There is no component called \`${name}\`. The nearest are ${listed(nearest.map((near) => `\`${near.name}\``))}.`
}
