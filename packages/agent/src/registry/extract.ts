import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
import ts from 'typescript'
import { createChecker } from 'vue-component-meta'
import type { ComponentMetaChecker, PropertyMeta } from 'vue-component-meta'
import { parse } from 'vue/compiler-sfc'

// What can be read from a component itself: its props, `v-model` bindings, events, slots and
// exposed members, each with its type and the JSDoc written on it. It is read from the source with
// `vue-component-meta`, which sees the component the way `vue-tsc` does. This module runs when the
// registry is built and is not part of what the package ships.

/** What is read from one component. Every description is the JSDoc of the member, or empty. */
export interface Extracted {
  /** The name of the component: the name of its file. */
  name: string
  props: { name: string; type: string; values?: string[]; required: boolean; default?: string; description: string }[]
  models: { name: string; type: string; description: string }[]
  events: { name: string; payload: string; description: string }[]
  slots: { name: string; description: string }[]
  exposed: { name: string; type: string; description: string }[]
}

/**
 * JSDoc as one line for each paragraph: a comment is wrapped where its line ran out, and that is
 * not a line break in what it says.
 */
function oneLinePerParagraph(text: string): string {
  return text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.replace(/\s+/g, ' ').trim())
    .filter((paragraph) => paragraph !== '')
    .join('\n\n')
}

/**
 * The type of a prop without the `undefined` that being optional adds to it: `required` already
 * says it can be left out.
 */
function withoutOptionalUndefined(prop: PropertyMeta): string {
  return prop.required ? prop.type : prop.type.replace(/ \| undefined$/, '')
}

/** The string literals of a prop's type, when the type is a union of two or more of them and nothing else. */
function stringLiteralsOf(prop: PropertyMeta): string[] | undefined {
  const type = prop.getTypeObject()
  const members = (type.isUnion() ? type.types : [type]).filter(
    (member) => prop.required || (member.flags & ts.TypeFlags.Undefined) === 0,
  )
  const values: string[] = []
  for (const member of members) {
    if (!member.isStringLiteral()) return undefined
    values.push(member.value)
  }
  return values.length >= 2 ? values : undefined
}

/** What is read from the `<script setup>` of a component as it is written, where the checker does not have it. */
interface FromSource {
  /** The JSDoc on each event of `defineEmits<{ name: [payload] }>()`. */
  eventDescriptions: Map<string, string>
  /** The models whose type is written with `undefined` in it: `defineModel<string | undefined>()`. */
  modelsWithUndefined: Set<string>
}

/**
 * Reads the two things the checker loses on the way from the source.
 *
 * It reads an event's description from its call signature. For `defineEmits<{ name: [payload] }>()`
 * Vue derives that signature from the property, and the comment on the property does not follow
 * it. The other form, `defineEmits<{ (event: 'name', payload): void }>()`, is read by the checker.
 *
 * And it reads every model that is not required as `T | undefined`, whether `undefined` was
 * written in its type or was added because the model can be left unbound.
 */
function readSource(file: string): FromSource {
  const eventDescriptions = new Map<string, string>()
  const modelsWithUndefined = new Set<string>()
  const script = parse(readFileSync(file, 'utf8'), { filename: file }).descriptor.scriptSetup
  if (!script) return { eventDescriptions, modelsWithUndefined }
  const source = ts.createSourceFile(`${file}.ts`, script.content, ts.ScriptTarget.Latest, true)

  const readEmits = (events: ts.TypeNode): void => {
    if (!ts.isTypeLiteralNode(events)) return
    for (const member of events.members) {
      if (!ts.isPropertySignature(member)) continue
      if (!ts.isIdentifier(member.name) && !ts.isStringLiteral(member.name)) continue
      const comment = ts.getJSDocCommentsAndTags(member).find((doc) => ts.isJSDoc(doc))?.comment
      eventDescriptions.set(member.name.text, ts.getTextOfJSDocComment(comment) ?? '')
    }
  }
  const readModel = (type: ts.TypeNode, name: ts.Expression | undefined): void => {
    const members = ts.isUnionTypeNode(type) ? type.types : [type]
    if (members.some((member) => member.kind === ts.SyntaxKind.UndefinedKeyword))
      modelsWithUndefined.add(name && ts.isStringLiteralLike(name) ? name.text : 'modelValue')
  }
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      const type = node.typeArguments?.[0]
      if (type && node.expression.text === 'defineEmits') readEmits(type)
      if (type && node.expression.text === 'defineModel') readModel(type, node.arguments[0])
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return { eventDescriptions, modelsWithUndefined }
}

/** Reads one component, the `.vue` file at `file`, with a checker of `vue-component-meta`. */
export function extractComponent(checker: ComponentMetaChecker, file: string): Extracted {
  const meta = checker.getComponentMeta(file)
  const fromSource = readSource(file)

  // The checker marks what every component takes, `class`, `style`, `key`, `ref` and the like, as global.
  const declared = meta.props.filter((prop) => !prop.global)
  // A `v-model` binding is a prop and an `update:` event for it. It is listed once, as a model.
  const emitted = new Set(meta.events.map((event) => event.name))
  const isModel = (prop: PropertyMeta): boolean => emitted.has(`update:${prop.name}`)
  const modelUpdates = new Set(declared.filter(isModel).map((prop) => `update:${prop.name}`))

  return {
    name: basename(file, '.vue'),
    props: declared
      .filter((prop) => !isModel(prop))
      .map((prop) => {
        const values = stringLiteralsOf(prop)
        return {
          name: prop.name,
          type: withoutOptionalUndefined(prop),
          ...(values && { values }),
          required: prop.required,
          ...(prop.default !== undefined && { default: prop.default }),
          description: oneLinePerParagraph(prop.description),
        }
      }),
    models: declared.filter(isModel).map((prop) => ({
      name: prop.name,
      type: fromSource.modelsWithUndefined.has(prop.name) ? prop.type : withoutOptionalUndefined(prop),
      description: oneLinePerParagraph(prop.description),
    })),
    events: meta.events
      .filter((event) => !modelUpdates.has(event.name))
      .map((event) => ({
        name: event.name,
        payload: event.type,
        description: oneLinePerParagraph(event.description || (fromSource.eventDescriptions.get(event.name) ?? '')),
      })),
    slots: meta.slots.map((slot) => ({ name: slot.name, description: oneLinePerParagraph(slot.description) })),
    exposed: meta.exposed.map((member) => ({
      name: member.name,
      type: member.type,
      description: oneLinePerParagraph(member.description),
    })),
  }
}

/**
 * A function that reads components, one `.vue` file at a time, in the project of the given
 * `tsconfig.json`. The project is loaded once and used for every file.
 */
export function createExtractor(tsconfigPath: string): (file: string) => Extracted {
  const checker = createChecker(tsconfigPath)
  return (file) => extractComponent(checker, file)
}
