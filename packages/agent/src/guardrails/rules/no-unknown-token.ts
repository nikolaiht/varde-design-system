import type { TokenEntry } from '@varde/tokens'
import type { Rule } from 'eslint'
import valueParser from 'postcss-value-parser'
import { nearestByName, TOKEN_PREFIX } from '../../tokens/tokens.ts'
import { formatMessage, MORE_ABOUT_TOKENS, oneOf } from '../message.ts'
import { forEachDeclaration, forEachProperty, locateInValue } from '../styles.ts'
import type { StyleDeclaration } from '../styles.ts'

// `var(--vd-…)` with a name that is not a token. The name is Varde's by its prefix, so it is
// either a token or a custom property the file declares itself.

const WHY = 'This custom property does not exist, so the declaration falls back to nothing or to an inherited value.'

/** A `var()` in a value: the custom property it reads, and where in the value it starts and ends. */
interface Reference {
  name: string
  start: number
  end: number
}

/** Every `var()` of a value, in the order they are written. One inside the fallback of another is one more. */
function references(value: string): Reference[] {
  const found: Reference[] = []
  valueParser(value).walk((node) => {
    if (node.type !== 'function' || node.value.toLowerCase() !== 'var') return
    const name = node.nodes.find((argument) => argument.type === 'word')
    if (name) found.push({ name: name.value, start: node.sourceIndex, end: node.sourceEndIndex })
  })
  return found
}

/** The custom property an `@property` rule registers, from the at-rule as a declaration carries it. */
function registered(atRule: string): string | undefined {
  return /^property\s+(--\S+)/i.exec(atRule)?.[1]
}

/** The tokens one of which is to be used, each as a `var()` in backticks. */
function listed(tokens: TokenEntry[]): string {
  if (tokens.length === 0) return 'A token of `@varde/tokens`.'
  return oneOf(tokens.map((token) => `\`var(${token.cssVar})\``))
}

export function noUnknownToken(tokens: TokenEntry[]): Rule.RuleModule {
  const known = new Set(tokens.map((token) => token.cssVar))

  return {
    meta: {
      type: 'problem',
      docs: { description: 'Disallow `var(--vd-…)` with a name that is not a token of Varde.' },
      schema: [],
    },
    create: (context) => ({
      Program() {
        const declarations: StyleDeclaration[] = []
        forEachDeclaration(context, (declaration) => declarations.push(declaration))

        // What the file declares is known wherever in the file it is used, so it is gathered first.
        // A custom property is declared where it is set, also to a value that is not written out.
        const declared = new Set<string>()
        forEachProperty(context, (property) => {
          if (property.startsWith('--')) declared.add(property)
        })
        for (const { atRules } of declarations) {
          for (const atRule of atRules) {
            const name = registered(atRule)
            if (name !== undefined) declared.add(name)
          }
        }

        // Each `var()` with an unknown name is a finding of its own, where it is in the value.
        for (const declaration of declarations)
          for (const { name, start, end } of references(declaration.value)) {
            // A name SCSS puts together, as in `--vd-space-#{$size}`, is not a name until it is compiled.
            if (!name.startsWith(TOKEN_PREFIX) || name.includes('#{') || known.has(name) || declared.has(name)) continue
            context.report({
              loc: locateInValue(context, declaration, start, end),
              message: formatMessage({
                found: `Unknown custom property \`${name}\`.`,
                why: WHY,
                instead: listed(nearestByName(tokens, name)),
                more: MORE_ABOUT_TOKENS,
              }),
            })
          }
      },
    }),
  }
}
