import type { Rule } from 'eslint'
import type { AST } from 'vue-eslint-parser'
import type { Registry } from '../../registry/schema.ts'
import { formatMessage, moreAboutComponent } from '../message.ts'
import { staticString } from '../styles.ts'
import type { VueParserServices } from '../styles.ts'

// A raw HTML element where Varde has a component. Which elements those are is read from the
// `replaces` of each component in the registry, and from nowhere else.

type Condition = NonNullable<Registry['components'][number]['replaces'][number]['where']>[number]

/** One element a component replaces: the component, and the conditions the element must meet. */
interface Replacement {
  component: string
  where: Condition[]
}

const WHY =
  'Varde has a component for this, which carries the styling, the states and the accessibility behaviour that a raw element lacks.'

/** The namespace of an HTML element. An `<a>` inside an `<svg>` is in another, and is not the element a component replaces. */
const HTML = 'http://www.w3.org/1999/xhtml'

/**
 * What an attribute of an element is: the value it is written with, `'missing'` when the element
 * does not have it, and `'unknown'` when it is bound to something only the running application
 * knows, or could be among the attributes of a `v-bind` without a name.
 */
function attributeOf(element: AST.VElement, name: string): { value: string } | 'missing' | 'unknown' {
  let couldBeBound = false
  for (const attribute of element.startTag.attributes) {
    if (!attribute.directive) {
      if (attribute.key.name === name) return { value: attribute.value?.value ?? '' }
      continue
    }
    if (attribute.key.name.name !== 'bind') continue
    const { argument } = attribute.key
    if (argument?.type !== 'VIdentifier') {
      // `v-bind="attributes"` and `:[name]="value"` can each set any attribute.
      couldBeBound = true
      continue
    }
    if (argument.name !== name) continue
    const value = staticString(attribute.value?.expression)
    return value === undefined ? 'unknown' : { value }
  }
  return couldBeBound ? 'unknown' : 'missing'
}

/**
 * The element as a replacement describes it, such as `<input type="email">`, when it meets every
 * condition of the replacement. `undefined` when it does not, and when a condition cannot be known.
 */
function describeMatch(element: AST.VElement, replacement: Replacement): string | undefined {
  let attributes = ''
  for (const { attribute, values, orMissing } of replacement.where) {
    const found = attributeOf(element, attribute)
    if (found === 'unknown') return undefined
    if (found === 'missing') {
      if (!orMissing) return undefined
      continue
    }
    // The values of an enumerated attribute, such as `type`, are matched without regard to case.
    const written = found.value.trim().toLowerCase()
    if (!values.some((value) => value.toLowerCase() === written)) return undefined
    attributes += ` ${attribute}="${found.value}"`
  }
  return `<${element.rawName}${attributes}>`
}

export function noRawElement(registry: Registry): Rule.RuleModule {
  const replacements = new Map<string, Replacement[]>()
  for (const component of registry.components)
    for (const { element, where = [] } of component.replaces)
      replacements.set(element, [...(replacements.get(element) ?? []), { component: component.name, where }])

  return {
    meta: {
      type: 'problem',
      docs: { description: 'Disallow a raw HTML element where Varde has a component.' },
      schema: [],
    },
    create(context) {
      const services = context.sourceCode.parserServices as Partial<VueParserServices> | undefined
      if (!services?.defineTemplateBodyVisitor) return {}
      return services.defineTemplateBodyVisitor({
        VElement(element: AST.VElement) {
          // A component is written in PascalCase or with a hyphen, so the name as it is written is
          // the name of an HTML element only when it is one. `name` is the same name in lower case.
          if (element.namespace !== HTML) return
          for (const replacement of replacements.get(element.rawName) ?? []) {
            const described = describeMatch(element, replacement)
            if (described === undefined) continue
            context.report({
              loc: element.startTag.loc,
              message: formatMessage({
                found: `Raw \`${described}\` element.`,
                why: WHY,
                instead: `\`${replacement.component}\` from \`${registry.package.name}\`.`,
                more: moreAboutComponent(replacement.component),
              }),
            })
            return
          }
        },
      }) as Rule.RuleListener
    },
  }
}
