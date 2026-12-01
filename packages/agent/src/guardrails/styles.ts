import type { AST as ESLintAST, Rule, SourceCode } from 'eslint'
import postcss from 'postcss'
import type { ChildNode, Container, Document, Parser, Root } from 'postcss'
import { parse as parseScss } from 'postcss-scss'
import type { AST, parseForESLint } from 'vue-eslint-parser'

// The styles of a `.vue` file, read once for every rule that asks: the declarations of its
// `<style>` blocks, of static `style` attributes and of what is written out in a `:style` binding,
// and the selectors of the blocks. Each has its place in the `.vue` file, not in the block.

type SourceLocation = ESLintAST.SourceLocation

/** What `vue-eslint-parser` gives a rule besides the syntax tree. */
export type VueParserServices = NonNullable<ReturnType<typeof parseForESLint>['services']>

export interface StyleDeclaration {
  property: string
  value: string
  loc: SourceLocation
  /**
   * Selector of the enclosing rule, undefined for an inline style. In a nested rule it is the
   * selector as it is written there, such as `&:hover`.
   */
  selector?: string
  /** Params of enclosing at-rules, outermost first, e.g. ['media (forced-colors: active)']. */
  atRules: string[]
  /**
   * Where in the file the first character of `value` is, when the value is written in the file
   * exactly as it is here. It is not when the value has a comment in it, or is in an attribute or
   * a string that writes a character another way, such as `&quot;` or `\'`.
   */
  valueOffset?: number
}

/** What the message of every problem about styles that could not be read starts with. */
export const CANNOT_CHECK = 'Cannot check this style block:'

interface FileStyles {
  declarations: StyleDeclaration[]
  /**
   * Every property the file sets, once for each place it is set, whether or not its value could
   * be read: `'--local': size` in an object bound to `:style` sets `--local`.
   */
  properties: { property: string; loc: SourceLocation }[]
  selectors: { selector: string; loc: SourceLocation }[]
  /** The at-rules of the blocks, each placed on its name and params, without its body. */
  atRules: { name: string; params: string; loc: SourceLocation }[]
  /** The blocks and inline styles that could not be read, and why. */
  unreadable: { loc: SourceLocation; message: string }[]
  /** Whether a rule has reported `unreadable`. */
  reported: boolean
}

/**
 * Where the text that was parsed is in the file: `offset` is where its first character is, and is
 * `undefined` when the text is not written in the file as it was parsed. A declaration is then
 * placed on `fallback`.
 */
type Placement = { offset: number; fallback?: undefined } | { offset?: undefined; fallback: SourceLocation }

/** The languages of a `<style>` block that are read, and what parses each. No `lang` is `css`. */
const PARSERS = new Map<string, Parser<Root>>([
  ['css', postcss.parse],
  ['postcss', postcss.parse],
  ['scss', parseScss],
])

/**
 * The text of an expression that is a string written out: a string literal, or a template literal
 * with nothing interpolated. `undefined` for any other expression.
 */
export function staticString(expression: AST.Node | null | undefined): string | undefined {
  if (expression?.type === 'Literal') return typeof expression.value === 'string' ? expression.value : undefined
  if (expression?.type === 'TemplateLiteral' && expression.expressions.length === 0)
    return expression.quasis[0]?.value.cooked ?? undefined
  return undefined
}

/** `marginTop` as CSS names it: `margin-top`. A custom property is left as it is. */
function cssName(property: string): string {
  return property.startsWith('--') ? property : property.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)
}

/** What PostCSS said was wrong, without the name of a file there is none of. */
function reasonOf(thrown: unknown): string {
  if (thrown instanceof postcss.CssSyntaxError) return thrown.reason
  return thrown instanceof Error ? thrown.message : String(thrown)
}

/** The selector of the rule a node is in, and the at-rules around it, outermost first. */
function surroundings(node: ChildNode): Pick<StyleDeclaration, 'selector' | 'atRules'> {
  let selector: string | undefined
  const atRules: string[] = []
  for (let parent: Container | Document | undefined = node.parent; parent; parent = parent.parent) {
    if (parent.type === 'rule') selector ??= (parent as postcss.Rule).selector
    if (parent.type === 'atrule') {
      const { name, params } = parent as postcss.AtRule
      atRules.unshift(params === '' ? name : `${name} ${params}`)
    }
  }
  return { selector, atRules }
}

/** Adds the declarations of parsed CSS, and its selectors when it is a block, to the styles of the file. */
function collect(root: Root, css: string, placement: Placement, sourceCode: SourceCode, inline: boolean, styles: FileStyles): void {
  const { offset } = placement
  const locate = (start: number, end: number): SourceLocation =>
    offset === undefined
      ? placement.fallback
      : { start: sourceCode.getLocFromIndex(offset + start), end: sourceCode.getLocFromIndex(offset + end) }
  root.walk((node) => {
    const start = node.source?.start?.offset
    if (start === undefined) return
    if (node.type === 'decl') {
      // The end PostCSS gives is after the semicolon, when there is one.
      let end = node.source?.end?.offset ?? start
      if (css[end - 1] === ';') end -= 1
      // The value is after the property and what is between the two, unless it has been tidied.
      const valueStart = start + node.prop.length + (node.raws.between ?? '').length
      const asWritten = offset !== undefined && css.startsWith(node.value, valueStart)
      styles.properties.push({ property: node.prop, loc: locate(start, end) })
      styles.declarations.push({
        property: node.prop,
        value: node.value,
        loc: locate(start, end),
        ...(inline ? { atRules: [] } : surroundings(node)),
        ...(asWritten ? { valueOffset: offset + valueStart } : {}),
      })
    } else if (node.type === 'rule' && !inline) {
      const written = node.raws.selector?.raw ?? node.selector
      styles.selectors.push({ selector: node.selector, loc: locate(start, start + written.length) })
    } else if (node.type === 'atrule' && !inline) {
      const written = `@${node.name}${node.raws.afterName ?? ''}${node.raws.params?.raw ?? node.params}`
      styles.atRules.push({ name: node.name, params: node.params, loc: locate(start, start + written.length) })
    }
  })
}

/** Reads one `<style>` block. */
function readBlock(block: AST.VElement, sourceCode: SourceCode, styles: FileStyles): void {
  if (!block.endTag) return
  const langAttribute = block.startTag.attributes.find((attribute) => !attribute.directive && attribute.key.name === 'lang')
  const lang = (langAttribute?.value as AST.VLiteral | null | undefined)?.value ?? 'css'
  const parse = PARSERS.get(lang)
  if (!parse) {
    styles.unreadable.push({
      loc: block.startTag.loc,
      message: `${CANNOT_CHECK} \`lang="${lang}"\` is not a language the guardrails read. They read CSS and SCSS.`,
    })
    return
  }
  const offset = block.startTag.range[1]
  const css = sourceCode.text.slice(offset, block.endTag.range[0])
  let root: Root
  try {
    root = parse(css)
  } catch (error) {
    let where = ''
    if (error instanceof postcss.CssSyntaxError && error.line !== undefined && error.column !== undefined) {
      // PostCSS counts lines in the block. The first of them is the rest of the line `<style>` is on.
      const first = sourceCode.getLocFromIndex(offset)
      const line = first.line + error.line - 1
      const column = error.line === 1 ? first.column + error.column : error.column
      where = ` at line ${line}, column ${column}`
    }
    styles.unreadable.push({
      loc: block.startTag.loc,
      message: `${CANNOT_CHECK} it could not be parsed (${reasonOf(error)}${where}).`,
    })
    return
  }
  collect(root, css, { offset }, sourceCode, false, styles)
}

/**
 * Reads an inline style: the text of a `style` attribute, or a string bound to `:style`. `node` is
 * the attribute value or the string, with its quotes. When the text between the quotes is the
 * style as it is written, a declaration is placed where it is. When it is not, because the text
 * has a character reference or an escape in it, every declaration is placed on `node`.
 */
function readInline(css: string, node: AST.VLiteral | AST.ESLintExpression, sourceCode: SourceCode, styles: FileStyles): void {
  let root: Root
  try {
    root = postcss.parse(css)
  } catch (error) {
    styles.unreadable.push({
      loc: node.loc,
      message: `${CANNOT_CHECK} the inline style could not be parsed (${reasonOf(error)}).`,
    })
    return
  }
  const offset = node.range[0] + 1
  const asWritten = sourceCode.text.slice(offset, node.range[1] - 1) === css
  collect(root, css, asWritten ? { offset } : { fallback: node.loc }, sourceCode, true, styles)
}

/**
 * The expressions one of which an expression turns out to be, as far as that is written out: both
 * branches of a condition, the right side of `&&`, `||` and `??`, the elements of an array, and of
 * each of those the same. Anything else is the expression itself.
 */
function outcomes(expression: AST.Node | null | undefined): AST.Node[] {
  if (!expression) return []
  if (expression.type === 'ConditionalExpression') return [...outcomes(expression.consequent), ...outcomes(expression.alternate)]
  if (expression.type === 'LogicalExpression') return outcomes(expression.right)
  if (expression.type === 'ArrayExpression')
    return expression.elements.flatMap((element) => (element?.type === 'SpreadElement' ? [] : outcomes(element)))
  return [expression]
}

/**
 * A value written out in an object bound to `:style`: the text of a string, or a number as it is
 * written. `offset` is where the text is in the file, and is `undefined` when a string has an
 * escape that writes a character another way. `undefined` for any other expression.
 */
function writtenValue(expression: AST.Node, sourceCode: SourceCode): { value: string; offset?: number } | undefined {
  const [start, end] = expression.range
  if (expression.type === 'Literal' && typeof expression.value === 'number') return { value: sourceCode.text.slice(start, end), offset: start }
  const value = staticString(expression)
  if (value === undefined) return undefined
  // The text is between the quotes of the string.
  return sourceCode.text.slice(start + 1, end - 1) === value ? { value, offset: start + 1 } : { value }
}

/**
 * Reads what an object bound to `:style` writes out. A property whose name is known is one the
 * file sets, and each value it is written to have is a declaration.
 */
function readObject(object: AST.ESLintObjectExpression, sourceCode: SourceCode, styles: FileStyles): void {
  for (const property of object.properties) {
    if (property.type !== 'Property' || property.computed) continue
    const name = property.key.type === 'Identifier' ? property.key.name : staticString(property.key)
    if (name === undefined) continue
    styles.properties.push({ property: cssName(name), loc: property.loc })
    for (const outcome of outcomes(property.value)) {
      const written = writtenValue(outcome, sourceCode)
      if (!written) continue
      styles.declarations.push({
        property: cssName(name),
        value: written.value,
        loc: property.loc,
        atRules: [],
        ...(written.offset === undefined ? {} : { valueOffset: written.offset }),
      })
    }
  }
}

/** Reads the inline styles of an element of the template, and of every element in it. */
function readElement(element: AST.VElement, sourceCode: SourceCode, styles: FileStyles): void {
  for (const attribute of element.startTag.attributes) {
    if (!attribute.directive) {
      if (attribute.key.name === 'style' && attribute.value) readInline(attribute.value.value, attribute.value, sourceCode, styles)
      continue
    }
    const { name, argument } = attribute.key
    if (name.name !== 'bind' || argument?.type !== 'VIdentifier' || argument.name !== 'style') continue
    // What is bound is an object, a string, or an array or a choice of them.
    for (const outcome of outcomes(attribute.value?.expression)) {
      if (outcome.type === 'ObjectExpression') {
        readObject(outcome, sourceCode, styles)
        continue
      }
      const css = staticString(outcome)
      if (css !== undefined) readInline(css, outcome as AST.ESLintExpression, sourceCode, styles)
    }
  }
  for (const child of element.children) if (child.type === 'VElement') readElement(child, sourceCode, styles)
}

function read(sourceCode: SourceCode): FileStyles {
  const styles: FileStyles = { declarations: [], properties: [], selectors: [], atRules: [], unreadable: [], reported: false }
  const services = sourceCode.parserServices as Partial<VueParserServices> | undefined
  // A file that `vue-eslint-parser` did not parse has no document, and so no styles.
  for (const child of services?.getDocumentFragment?.()?.children ?? []) {
    if (child.type !== 'VElement') continue
    if (child.name === 'style') readBlock(child, sourceCode, styles)
    else if (child.name === 'template') readElement(child, sourceCode, styles)
  }
  return styles
}

/** The styles of each file, kept for as long as the file is being checked, so every rule reads the one parse. */
const stylesByFile = new WeakMap<SourceCode, FileStyles>()

/**
 * The styles of the file a rule is checking. What could not be read is reported here, as a problem
 * of the first rule that asks, so it is reported once however many rules read the styles.
 */
function stylesOf(context: Rule.RuleContext): FileStyles {
  const { sourceCode } = context
  let styles = stylesByFile.get(sourceCode)
  if (!styles) {
    styles = read(sourceCode)
    stylesByFile.set(sourceCode, styles)
  }
  if (!styles.reported) {
    styles.reported = true
    for (const { loc, message } of styles.unreadable) context.report({ loc, message })
  }
  return styles
}

/**
 * Visits every declaration in the file's `<style>` blocks, static `style` attributes, and what
 * is written out in a `:style` binding, with its position in the `.vue` file. In a binding that
 * is a string, or an object with strings and numbers as values, also where one of them is a
 * branch of a condition, the right side of `&&`, `||` or `??`, or an element of an array. A
 * property with two values written out, as in `color: dark ? '#fff' : '#000'`, is two declarations.
 */
export function forEachDeclaration(context: Rule.RuleContext, visit: (declaration: StyleDeclaration) => void): void {
  for (const declaration of stylesOf(context).declarations) visit(declaration)
}

/**
 * Visits every property the file sets, once for each place it is set, with the place: the
 * property of every declaration `forEachDeclaration` visits, and also of one whose value only the
 * running application knows, such as `'--local': size` in an object bound to `:style`.
 */
export function forEachProperty(context: Rule.RuleContext, visit: (property: string, loc: SourceLocation) => void): void {
  for (const { property, loc } of stylesOf(context).properties) visit(property, loc)
}

/**
 * Visits every at-rule in the file's `<style>` blocks, such as `@extend .card` in SCSS, with the
 * position of its name and params in the `.vue` file.
 */
export function forEachAtRule(context: Rule.RuleContext, visit: (name: string, params: string, loc: SourceLocation) => void): void {
  for (const { name, params, loc } of stylesOf(context).atRules) visit(name, params, loc)
}

/**
 * Where a part of a declaration's value is in the file, from the offsets of its ends in `value`,
 * which is what `postcss-value-parser` counts in. When the value is not written in the file as the
 * declaration has it, the part cannot be placed, and the answer is the whole declaration.
 */
export function locateInValue(context: Rule.RuleContext, declaration: StyleDeclaration, start: number, end: number): SourceLocation {
  const { valueOffset } = declaration
  if (valueOffset === undefined) return declaration.loc
  const { sourceCode } = context
  return { start: sourceCode.getLocFromIndex(valueOffset + start), end: sourceCode.getLocFromIndex(valueOffset + end) }
}

/** Visits every selector in the file's `<style>` blocks, with its position in the `.vue` file. */
export function forEachSelector(context: Rule.RuleContext, visit: (selector: string, loc: SourceLocation) => void): void {
  for (const { selector, loc } of stylesOf(context).selectors) visit(selector, loc)
}
