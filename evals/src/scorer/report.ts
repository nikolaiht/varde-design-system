import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ElementTypes, Namespaces, NodeTypes } from '@vue/compiler-dom'
import type { ElementNode, TemplateChildNode } from '@vue/compiler-dom'
import { parse } from '@vue/compiler-sfc'
import { runVueFiles } from './workspace-files.ts'
import type { ScoringWorkspace } from './workspace-files.ts'

// What is counted in the templates a run wrote: the elements that are components of Varde, and
// the raw elements a component of Varde replaces. Which those are is read from the registry of
// the `@varde/agent` installed in the workspace, as the guardrail `no-raw-element` reads it.

/** The registry of the installed package, from the workspace. */
const REGISTRY = 'node_modules/@varde/agent/dist/registry.json'

/** A condition on an attribute of a replaced element, as the registry writes it. */
interface Condition {
  attribute: string
  values: string[]
  orMissing?: boolean
}

interface Registry {
  components: { replaces: { element: string; where?: Condition[] }[] }[]
}

/** A string written as an expression, as in `:type="'radio'"`. */
const STRING_LITERAL = /^(['"`])([^'"`\\$]*)\1$/

/**
 * What an attribute of an element is: the value it is written with, `'missing'` when the element
 * does not have it, and `'unknown'` when it is bound to something only the running application knows.
 */
function attributeOf(element: ElementNode, name: string): { value: string } | 'missing' | 'unknown' {
  let couldBeBound = false
  for (const prop of element.props) {
    if (prop.type === NodeTypes.ATTRIBUTE) {
      if (prop.name === name) return { value: prop.value?.content ?? '' }
      continue
    }
    if (prop.name !== 'bind') continue
    // `v-bind="attributes"` and `:[name]="value"` can each set any attribute.
    if (prop.arg?.type !== NodeTypes.SIMPLE_EXPRESSION || !prop.arg.isStatic) {
      couldBeBound = true
      continue
    }
    if (prop.arg.content !== name) continue
    const written = prop.exp?.type === NodeTypes.SIMPLE_EXPRESSION ? STRING_LITERAL.exec(prop.exp.content.trim())?.[2] : undefined
    return written === undefined ? 'unknown' : { value: written }
  }
  return couldBeBound ? 'unknown' : 'missing'
}

/** Whether an element meets every condition. One that cannot be known is not met. */
function meets(element: ElementNode, where: Condition[]): boolean {
  return where.every(({ attribute, values, orMissing }) => {
    const found = attributeOf(element, attribute)
    if (found === 'unknown') return false
    if (found === 'missing') return orMissing === true
    const written = found.value.trim().toLowerCase()
    return values.some((value) => value.toLowerCase() === written)
  })
}

export interface TemplateCounts {
  vardeComponents: number
  rawElements: number
}

/** Counts in the `.vue` files of the run. A file whose template cannot be read adds nothing. */
export async function countElements(workspace: ScoringWorkspace): Promise<TemplateCounts> {
  const registry = JSON.parse(await readFile(join(workspace.dir, REGISTRY), 'utf8')) as Registry
  const replaced = new Map<string, Condition[][]>()
  for (const component of registry.components)
    for (const { element, where = [] } of component.replaces) replaced.set(element, [...(replaced.get(element) ?? []), where])

  const counts: TemplateCounts = { vardeComponents: 0, rawElements: 0 }
  const count = (nodes: TemplateChildNode[]): void => {
    for (const node of nodes) {
      if (node.type !== NodeTypes.ELEMENT) continue
      if (node.tag.startsWith('Vd') || node.tag.startsWith('vd-')) counts.vardeComponents++
      else if (node.tagType === ElementTypes.ELEMENT && node.ns === Namespaces.HTML && (replaced.get(node.tag) ?? []).some((where) => meets(node, where)))
        counts.rawElements++
      count(node.children)
    }
  }
  for (const file of await runVueFiles(workspace)) {
    const { descriptor } = parse(await readFile(join(workspace.dir, file), 'utf8'), { filename: file })
    count(descriptor.template?.ast?.children ?? [])
  }
  return counts
}
