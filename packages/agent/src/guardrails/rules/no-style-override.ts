import type { TokenEntry } from '@varde/tokens'
import type { Rule } from 'eslint'
import { formatMessage, MORE_ABOUT_COMPONENTS, MORE_ABOUT_TOKENS } from '../message.ts'
import { forEachAtRule, forEachProperty, forEachSelector } from '../styles.ts'

// Styles that reach into a component of Varde: a selector with one of its classes in it, an
// `@extend` of one of its classes, and a declaration that sets one of its tokens.

const WHY =
  "A component's internal classes are not part of its interface and change without notice, and overriding them breaks states the component has been tested in."
const INSTEAD =
  "The component's props. If no prop gives what the design asks for, say so in your final message. Do not work around it."

const WHY_NOT_A_TOKEN = 'Redefining a token changes every component that uses it, in ways none of them has been tested in.'
const INSTEAD_OF_A_TOKEN =
  'Leave the token as it is. For a value of your own, declare a custom property with another name, for example `--page-gutter`, and build it from tokens.'

/** What every class of a component of Varde begins with. */
const CLASS_PREFIX = 'vd-'

/** A character a class name is written with. */
const NAME_CHARACTER = /[\w-]|[^\0-\x7f]/

/** An attribute selector on `class`, without its brackets: what its value is, quoted or not. */
const CLASS_ATTRIBUTE = /^\s*class\s*[~|^$*]?=\s*(?:"([^"]*)"|'([^']*)'|([^\s\]]*))/i

/**
 * Whether a selector has a class of Varde in it: a class that begins with `vd-`, wherever it is,
 * also inside `:deep()`, `:is()` and the like, or an attribute selector on `class` whose value
 * has `vd-` in it. What is inside a string or a comment is not read as a selector.
 */
function reachesIntoComponent(selector: string): boolean {
  let index = 0
  /** Moves past what starts at `index` and ends with `close`, and gives what is between the two. */
  const through = (open: number, close: string): string => {
    const end = selector.indexOf(close, index + open)
    const inside = selector.slice(index + open, end === -1 ? undefined : end)
    index = end === -1 ? selector.length : end + close.length
    return inside
  }
  while (index < selector.length) {
    const character = selector[index] ?? ''
    if (character === '"' || character === "'") through(1, character)
    else if (selector.startsWith('/*', index)) through(2, '*/')
    else if (character === '[') {
      // The value of an attribute selector may be a string with a `]` in it.
      const start = index
      index += 1
      while (index < selector.length && selector[index] !== ']') {
        const inside = selector[index] ?? ''
        if (inside === '"' || inside === "'") through(1, inside)
        else index += 1
      }
      const value = CLASS_ATTRIBUTE.exec(selector.slice(start + 1, index))
      if ((value?.[1] ?? value?.[2] ?? value?.[3] ?? '').includes(CLASS_PREFIX)) return true
      index += 1
    } else if (character === '.') {
      let end = index + 1
      while (end < selector.length && NAME_CHARACTER.test(selector[end] ?? '')) end += 1
      if (selector.slice(index + 1, end).startsWith(CLASS_PREFIX)) return true
      index = end
    } else index += 1
  }
  return false
}

export function noStyleOverride(tokens: TokenEntry[]): Rule.RuleModule {
  const tokenProperties = new Set(tokens.map((token) => token.cssVar))

  return {
    meta: {
      type: 'problem',
      docs: { description: 'Disallow styles that reach into a component of Varde or give one of its tokens another value.' },
      schema: [],
    },
    create: (context) => ({
      Program() {
        forEachSelector(context, (selector, loc) => {
          if (!reachesIntoComponent(selector)) return
          context.report({
            loc,
            message: formatMessage({
              // A selector written over several lines is quoted on one.
              found: `Selector \`${selector.replace(/\s+/g, ' ')}\` styles the inside of a Varde component.`,
              why: WHY,
              instead: INSTEAD,
              more: MORE_ABOUT_COMPONENTS,
            }),
          })
        })
        // `@extend` of SCSS takes the styles of a selector, so it reaches where the selector does.
        forEachAtRule(context, (name, params, loc) => {
          if (name.toLowerCase() !== 'extend' || !reachesIntoComponent(params)) return
          context.report({
            loc,
            message: formatMessage({
              found: `Rule \`@${name} ${params.replace(/\s+/g, ' ')}\` takes its styles from the inside of a Varde component.`,
              why: WHY,
              instead: INSTEAD,
              more: MORE_ABOUT_COMPONENTS,
            }),
          })
        })
        // A token is set wherever its custom property is, whatever value it is given. A custom
        // property with the prefix of Varde that is not a token is the file's own.
        forEachProperty(context, (property, loc) => {
          if (!tokenProperties.has(property)) return
          context.report({
            loc,
            message: formatMessage({
              found: `Declaration sets the token \`${property}\`.`,
              why: WHY_NOT_A_TOKEN,
              instead: INSTEAD_OF_A_TOKEN,
              more: MORE_ABOUT_TOKENS,
            }),
          })
        })
      },
    }),
  }
}
