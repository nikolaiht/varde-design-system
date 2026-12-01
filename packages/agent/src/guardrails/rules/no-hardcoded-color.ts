import type { TokenEntry } from '@varde/tokens'
import type { Rule } from 'eslint'
import valueParser from 'postcss-value-parser'
import type { FunctionNode, Node } from 'postcss-value-parser'
import { isHexColour, NAMED_COLOURS, SYSTEM_COLOURS } from '../../tokens/colours.ts'
import { COLOUR_GROUPS, TOKEN_PREFIX } from '../../tokens/tokens.ts'
import type { TokenGroup } from '../../tokens/tokens.ts'
import { formatMessage, MORE_ABOUT_TOKENS, tokensInsteadOf } from '../message.ts'
import { forEachDeclaration, locateInValue } from '../styles.ts'
import type { StyleDeclaration } from '../styles.ts'

// A colour written out in a declaration: a hex colour, a colour function, a named colour, or a
// system colour where the user has not asked for forced colours.

const WHY = 'A hard-coded colour does not change with the theme and has no checked contrast.'

/** The functions that make a colour. */
const COLOUR_FUNCTIONS = new Set(['rgb', 'rgba', 'hsl', 'hsla', 'hwb', 'lab', 'lch', 'oklab', 'oklch', 'color', 'color-mix'])

/**
 * The properties that take names the author has chosen and no colour: an animation, a property to
 * transition, a typeface, a grid line or area, a container, a counter or a counter style. A word
 * in them, such as `tan`, `gold` or `highlight`, is a name and not a colour.
 */
const TAKES_NO_COLOUR = new RegExp(
  `^(?:${[
    'animation',
    'animation-name',
    'transition',
    'transition-property',
    'font',
    'font-family',
    'content',
    'counter-.+',
    'will-change',
    'view-transition-name',
    'grid',
    'grid-area',
    'grid-template',
    'grid-template-areas',
    'grid-(?:row|column)(?:-start|-end)?',
    'container',
    'container-name',
    'list-style',
    'list-style-type',
  ].join('|')})$`,
)

const FORCED_COLOURS_ACTIVE = /\(\s*forced-colors\s*:\s*active\s*\)/i

/**
 * Whether an at-rule is a media query that requires forced colours, in which a system colour is
 * what is asked for. A query that negates something, or that has an alternative without forced
 * colours (`print, (forced-colors: active)`), does not require them.
 */
function requiresForcedColours(atRule: string): boolean {
  const [, query] = /^media\s+(.*)$/is.exec(atRule) ?? []
  if (query === undefined || /\b(?:not|or)\b/i.test(query)) return false
  return query.split(',').every((alternative) => FORCED_COLOURS_ACTIVE.test(alternative))
}

/** The keywords that stand for no colour of their own. */
const NO_COLOUR_OF_ITS_OWN = new Set(['transparent', 'currentcolor'])

/** Whether a node is a colour that is a token, `transparent`, `currentColor`, or made of nothing but those. */
function isTokenColour(node: Node): boolean {
  if (node.type === 'word') return NO_COLOUR_OF_ITS_OWN.has(node.value.toLowerCase())
  if (node.type !== 'function') return false
  const name = node.value.toLowerCase()
  // A token with a fallback is the token or what it falls back to, which is written out.
  if (name === 'var') return node.nodes.length === 1 && node.nodes[0]?.type === 'word' && node.nodes[0].value.startsWith(TOKEN_PREFIX)
  return COLOUR_FUNCTIONS.has(name) && isMadeOfTokens(node)
}

/**
 * Whether a colour function makes its colour from tokens alone: `color-mix()` whose colours are
 * each a token colour, with or without a percentage, and the relative syntax, `rgb(from …)` and
 * the like, whose origin is a token colour and whose channels are passed on as they are (`r g b`).
 * A literal colour, a number for a channel or a calculation of one makes it a colour of its own.
 * The alpha after the slash may be a number.
 */
function isMadeOfTokens(colour: FunctionNode): boolean {
  const parts = colour.nodes.filter((node) => node.type !== 'space' && node.type !== 'comment')
  const isPercentage = (node: Node) => node.type === 'word' && /^[\d.]+%$/.test(node.value)
  if (colour.value.toLowerCase() === 'color-mix') {
    // The arguments are separated by commas: how to mix, then each colour.
    const mixed: Node[][] = [[]]
    for (const part of parts) {
      if (part.type === 'div' && part.value === ',') mixed.push([])
      else mixed.at(-1)?.push(part)
    }
    const colours = mixed.slice(1)
    return (
      colours.length > 0 &&
      colours.every((argument) => {
        const rest = argument.filter((node) => !isPercentage(node))
        return rest.length === 1 && rest[0] !== undefined && isTokenColour(rest[0])
      })
    )
  }
  const [from, origin, ...channels] = parts
  if (from?.type !== 'word' || from.value.toLowerCase() !== 'from' || origin === undefined || !isTokenColour(origin)) return false
  const slash = channels.findIndex((node) => node.type === 'div' && node.value === '/')
  const beforeAlpha = slash === -1 ? channels : channels.slice(0, slash)
  // A channel passed on is a word that is not a number: `r`, `l`, or the colour space of `color()`.
  return beforeAlpha.every((node) => node.type === 'word' && valueParser.unit(node.value) === false)
}

/**
 * The groups of tokens a colour of a property is among, and what a token of them is called: the
 * colours of text for `color`, of surfaces and fills for a background, of borders for a border or
 * an outline, and every colour for anything else, such as `box-shadow`, `fill` and `stroke`.
 */
function tokensFor(property: string): { groups: readonly TokenGroup[]; kind: string } {
  if (property === 'color') return { groups: ['text'], kind: 'text colour' }
  if (property.startsWith('background')) return { groups: ['surface', 'fill'], kind: 'surface or fill colour' }
  if (property.startsWith('border') || property.startsWith('outline')) return { groups: ['border'], kind: 'border colour' }
  return { groups: COLOUR_GROUPS, kind: 'colour' }
}

/** A colour found in a value: as it is written, where it starts and ends, and whether it is a system colour. */
interface Colour {
  written: string
  start: number
  end: number
  system: boolean
}

/** The colours written out in the value of a declaration, in the order they are written. */
function coloursOf({ property, value, atRules }: StyleDeclaration): Colour[] {
  const colours: Colour[] = []
  const wordsAreNames = TAKES_NO_COLOUR.test(property.toLowerCase())
  const forced = atRules.some(requiresForcedColours)
  valueParser(value).walk((node) => {
    const found = (system: boolean) =>
      colours.push({ written: value.slice(node.sourceIndex, node.sourceEndIndex), start: node.sourceIndex, end: node.sourceEndIndex, system })
    if (node.type === 'function') {
      const name = node.value.toLowerCase()
      // What `url()` holds is an address. A colour function is one colour, whatever it is made from.
      if (name === 'url') return false
      if (!COLOUR_FUNCTIONS.has(name)) return undefined
      if (!isMadeOfTokens(node)) found(false)
      return false
    }
    // A string, a comma and a space are none of them a colour.
    if (node.type !== 'word') return undefined
    const word = node.value.toLowerCase()
    if (isHexColour(word)) found(false)
    else if (wordsAreNames) return undefined
    else if (Object.hasOwn(NAMED_COLOURS, word)) found(false)
    else if (SYSTEM_COLOURS.has(word) && !forced) found(true)
    return undefined
  })
  return colours
}

export function noHardcodedColor(tokens: TokenEntry[]): Rule.RuleModule {
  return {
    meta: {
      type: 'problem',
      docs: { description: 'Disallow a colour written out in a declaration, where Varde has a token.' },
      schema: [],
    },
    create: (context) => ({
      Program() {
        forEachDeclaration(context, (declaration) => {
          const { property } = declaration
          const { groups, kind } = tokensFor(property.toLowerCase())
          for (const { written, start, end, system } of coloursOf(declaration))
            context.report({
              loc: locateInValue(context, declaration, start, end),
              message: formatMessage({
                found: system
                  ? `System colour \`${written}\` in \`${property}\`, outside \`@media (forced-colors: active)\`.`
                  : `Hard-coded colour \`${written}\` in \`${property}\`.`,
                why: WHY,
                instead: tokensInsteadOf(tokens, groups, written, kind),
                more: MORE_ABOUT_TOKENS,
              }),
            })
        })
      },
    }),
  }
}
