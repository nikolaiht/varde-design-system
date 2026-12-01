import type { TokenEntry } from '@varde/tokens'
import { nearestByValue, tokensOf, withValue } from '../tokens/tokens.ts'
import type { TokenGroup } from '../tokens/tokens.ts'

// The one shape of what a guardrail says: what was found, why it matters, what to use instead and
// where to read more. A message is one line of text, because that is what a linter carries, and it
// is read back into its parts by whatever reports the findings.

export interface MessageParts {
  /**
   * What was found, as one sentence that ends with a full stop. Code is quoted in backticks: a
   * full stop inside backticks does not end the sentence.
   */
  found: string
  /** Why it matters. */
  why: string
  /** What to use instead. */
  instead: string
  /** Where to read more. */
  more: string
}

const INSTEAD = ' Use instead: '
const MORE = ' Read more: '

/** Where to read more about a component. */
export function moreAboutComponent(name: string): string {
  return `MCP tool \`get_component\` with name "${name}", or \`npx varde component ${name}\`.`
}

/** Where to read more about the tokens. */
export const MORE_ABOUT_TOKENS = 'MCP tool `search_tokens`, or `npx varde tokens <words>`.'

/** Where to read more about the components. */
export const MORE_ABOUT_COMPONENTS = 'MCP tool `list_components`, or `npx varde component <Name>`.'

/** `a.`, `a or b.`, `a, b or c.`: the things one of which is to be used, as the end of a sentence. */
export function oneOf(items: string[]): string {
  const last = items.at(-1) ?? ''
  return items.length < 2 ? `${last}.` : `${items.slice(0, -1).join(', ')} or ${last}.`
}

/**
 * What to use in place of a value written out by hand: the two tokens of the group that are
 * nearest to it, each with its value. When the value cannot be compared with the tokens, the first
 * two of the group are named as examples of the `kind` of token to choose, such as `spacing`. A
 * `negative` value is given the tokens turned negative.
 */
export function tokensInsteadOf(
  tokens: TokenEntry[],
  group: TokenGroup | readonly TokenGroup[],
  value: string,
  kind: string,
  negative = false,
): string {
  const shown = (token: TokenEntry) => withValue(token, negative)
  const nearest = nearestByValue(tokens, group, value)
  if (nearest.length > 0) return oneOf(nearest.map(shown))
  const examples = tokensOf(tokens, group).slice(0, 2)
  if (examples.length === 0) return 'A token of `@varde/tokens`.'
  return `The ${kind} token that fits the purpose, such as ${oneOf(examples.map(shown))}`
}

/** "<found> <why> Use instead: <instead> Read more: <more>" */
export function formatMessage(parts: MessageParts): string {
  return `${parts.found} ${parts.why}${INSTEAD}${parts.instead}${MORE}${parts.more}`
}

/** Where the first sentence of `text` ends: after the first full stop that is outside backticks and before a space. */
function endOfFirstSentence(text: string): number {
  let quoted = false
  for (let index = 0; index < text.length; index++) {
    if (text[index] === '`') quoted = !quoted
    else if (!quoted && text[index] === '.' && text[index + 1] === ' ') return index + 1
  }
  return -1
}

/** The parts a message was written from by `formatMessage`. Any other text is refused. */
export function parseMessage(message: string): MessageParts {
  const end = endOfFirstSentence(message)
  const instead = message.indexOf(INSTEAD, end)
  const more = message.lastIndexOf(MORE)
  if (end === -1 || instead === -1 || more < instead)
    throw new Error(`This is not a guardrail message: ${message}`)
  return {
    found: message.slice(0, end),
    why: message.slice(end + 1, instead),
    instead: message.slice(instead + INSTEAD.length, more),
    more: message.slice(more + MORE.length),
  }
}
