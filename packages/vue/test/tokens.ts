import type { TokenName } from '@varde/tokens'

/**
 * The colour a token has in the page right now, in the form `getComputedStyle` reports colours
 * in, so a test can compare an element's computed colour with a token and not with a value.
 */
export function tokenColour(name: TokenName): string {
  const probe = document.createElement('span')
  probe.style.color = `var(--vd-${name})`
  document.body.append(probe)
  const colour = getComputedStyle(probe).color
  probe.remove()
  return colour
}
