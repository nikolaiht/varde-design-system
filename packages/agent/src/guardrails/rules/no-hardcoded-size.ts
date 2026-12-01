import type { TokenEntry } from '@varde/tokens'
import type { Rule } from 'eslint'
import valueParser from 'postcss-value-parser'
import type { Node } from 'postcss-value-parser'
import { TOKEN_PREFIX } from '../../tokens/tokens.ts'
import type { TokenGroup } from '../../tokens/tokens.ts'
import { formatMessage, MORE_ABOUT_TOKENS, tokensInsteadOf } from '../message.ts'
import { forEachDeclaration, locateInValue } from '../styles.ts'
import type { StyleDeclaration } from '../styles.ts'

// A size written out in a property the spacing and type scale is for: a length in the margin,
// padding, gap, radius and type properties, a number in `line-height`, and a weight in
// `font-weight`. Other properties, such as `width` and `border-width`, are not checked.

const WHY = 'A hard-coded size falls outside the spacing and type scale, so screens stop lining up with each other.'

/** The groups of tokens the checked properties take their sizes from. */
type SizeGroup = Extract<TokenGroup, 'space' | 'radius' | 'font-size' | 'line-height' | 'font-weight'>

/** What the properties that are checked hold. `letter-spacing` is checked, and has no tokens. */
type Scale = SizeGroup | 'letter-spacing' | 'font'

const SPACE = /^(?:(?:margin|padding|scroll-margin|scroll-padding)(?:-.+)?|gap|row-gap|column-gap)$/
/** `border-radius`, and the corner properties, physical (`border-top-left-radius`) and logical (`border-start-end-radius`). */
const RADIUS = /^border-(?:(?:top|bottom|start|end)-(?:left|right|start|end)-)?radius$/

function scaleOf(property: string): Scale | undefined {
  if (SPACE.test(property)) return 'space'
  if (RADIUS.test(property)) return 'radius'
  if (property === 'font-size' || property === 'line-height' || property === 'font-weight') return property
  if (property === 'letter-spacing' || property === 'font') return property
  return undefined
}

/** What a token of each group is called. */
const KIND: Record<SizeGroup, string> = {
  space: 'spacing',
  radius: 'radius',
  'font-size': 'font size',
  'line-height': 'line height',
  'font-weight': 'font weight',
}

/** The keywords every property takes, which say where a value comes from and are not a value. */
const GLOBAL_KEYWORDS = new Set(['inherit', 'initial', 'unset', 'revert', 'revert-layer'])

/**
 * The at-rules whose declarations are descriptors, of a typeface, a printed page, a counter or a
 * custom property, and not styles of a component. `@keyframes` is not one: what is inside it is.
 */
const DESCRIBES = /^(?:font-face|page|counter-style|property|font-palette-values)(?:\s|$)/i

/** A size found in a value: as it is written, where it starts and ends, and the tokens it is to be one of. */
interface Size {
  written: string
  start: number
  end: number
  /** `undefined` when there are no tokens for the property. */
  group: SizeGroup | undefined
  /** The value to find the nearest tokens to, without its sign. */
  compared: string
  negative: boolean
}

/** Whether a token is read somewhere inside a function. */
function readsToken(nodes: Node[]): boolean {
  let reads = false
  valueParser.walk(nodes, (node) => {
    if (node.type !== 'function' || node.value.toLowerCase() !== 'var') return
    if (node.nodes.some((argument) => argument.type === 'word' && argument.value.startsWith(TOKEN_PREFIX))) reads = true
  })
  return reads
}

/** The sizes written out in the value of a declaration of a checked property, in the order they are written. */
function sizesOf(value: string, scale: Scale): Size[] {
  const sizes: Size[] = []

  /** `besideToken` is whether the nodes are inside a `calc()` that also reads a token. */
  function read(nodes: Node[], besideToken: boolean): void {
    // In the `font` shorthand a length is the font size, and after the slash the line height.
    let afterSlash = false
    for (const node of nodes) {
      if (node.type === 'div' && node.value === '/') afterSlash = true
      if (node.type === 'function') {
        const name = node.value.toLowerCase()
        // What is inside `var()` is a name and what it falls back to, neither of them written to be used.
        if (name === 'var' || name === 'url') continue
        read(node.nodes, name === 'calc' ? besideToken || readsToken(node.nodes) : besideToken)
        continue
      }
      if (node.type !== 'word') continue
      const found = (group: SizeGroup | undefined, compared: string, negative = false) =>
        sizes.push({ written: node.value, start: node.sourceIndex, end: node.sourceEndIndex, group, compared, negative })

      const dimension = valueParser.unit(node.value)
      if (scale === 'font-weight') {
        // A weight is a number or a keyword. Anything else, such as a variable of SCSS, is not read.
        const keyword = /^[a-z-]+$/i.test(node.value) && !GLOBAL_KEYWORDS.has(node.value.toLowerCase())
        if (keyword || (dimension && dimension.unit === '')) found('font-weight', node.value)
        continue
      }
      if (!dimension) continue
      const number = Number(dimension.number)
      const unit = dimension.unit.toLowerCase()
      // Zero is no size, and a percentage is a share of something else.
      if (number === 0 || unit === '%') continue
      if (unit === '') {
        if (scale === 'line-height') found('line-height', node.value)
        continue
      }
      // One pixel taken from a token makes room for a border of one pixel.
      if (besideToken && unit === 'px' && Math.abs(number) === 1) continue
      const group = scale === 'letter-spacing' ? undefined : scale === 'font' ? (afterSlash ? 'line-height' : 'font-size') : scale
      found(group, `${Math.abs(number)}${unit}`, number < 0)
      afterSlash = false
    }
  }

  read(valueParser(value).nodes, false)
  return sizes
}

/** What to use in place of a size. */
function insteadOf(tokens: TokenEntry[], { property }: StyleDeclaration, { group, compared, negative }: Size): string {
  if (group === undefined)
    return `No value: Varde has no token for \`${property}\`, so remove the declaration. If the design asks for it, say so in your final message.`
  return tokensInsteadOf(tokens, group, compared, KIND[group], negative)
}

export function noHardcodedSize(tokens: TokenEntry[]): Rule.RuleModule {
  return {
    meta: {
      type: 'problem',
      docs: { description: 'Disallow a size written out in a spacing, radius or type property, where Varde has a token.' },
      schema: [],
    },
    create: (context) => ({
      Program() {
        forEachDeclaration(context, (declaration) => {
          const { property, value, atRules } = declaration
          const scale = scaleOf(property.toLowerCase())
          if (scale === undefined || atRules.some((atRule) => DESCRIBES.test(atRule))) return
          for (const size of sizesOf(value, scale))
            context.report({
              loc: locateInValue(context, declaration, size.start, size.end),
              message: formatMessage({
                found: `Hard-coded ${size.group === 'font-weight' ? 'font weight' : 'size'} \`${size.written}\` in \`${property}\`.`,
                why: WHY,
                instead: insteadOf(tokens, declaration, size),
                more: MORE_ABOUT_TOKENS,
              }),
            })
        })
      },
    }),
  }
}
