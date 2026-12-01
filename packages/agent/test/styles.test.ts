import tsParser from '@typescript-eslint/parser'
import { Linter } from 'eslint'
import type { Rule } from 'eslint'
import { expect, test } from 'vitest'
import vueParser from 'vue-eslint-parser'
import { forEachDeclaration, forEachSelector, locateInValue } from '../src/guardrails/styles.ts'

// Two rules that report what the helpers hand them, at the place the helpers say it is. A test
// reads a problem's position back out of the `.vue` file, so a position is right when the text
// there is the declaration.

const declarations: Rule.RuleModule = {
  create: (context) => ({
    Program() {
      forEachDeclaration(context, ({ property, value, selector, atRules, loc }) =>
        context.report({ loc, message: JSON.stringify({ property, value, selector, atRules }) }),
      )
    },
  }),
}

const selectors: Rule.RuleModule = {
  create: (context) => ({
    Program() {
      forEachSelector(context, (selector, loc) => context.report({ loc, message: selector }))
    },
  }),
}

// Reports the last word of every value, at the place `locateInValue` says it is.
const lastWords: Rule.RuleModule = {
  create: (context) => ({
    Program() {
      forEachDeclaration(context, (declaration) => {
        const start = declaration.value.lastIndexOf(' ') + 1
        const loc = locateInValue(context, declaration, start, declaration.value.length)
        context.report({ loc, message: declaration.value.slice(start) })
      })
    },
  }),
}

interface Found {
  rule: string
  message: string
  line: number
  column: number
  /** The text of the file from where the problem starts to where it ends. */
  text: string
}

function lint(code: string, rules: string[] = ['declarations']): Found[] {
  const messages = new Linter().verify(
    code,
    {
      files: ['**/*.vue'],
      languageOptions: { parser: vueParser, parserOptions: { parser: tsParser } },
      plugins: { probe: { rules: { declarations, selectors, lastWords } } },
      rules: Object.fromEntries(rules.map((rule) => [`probe/${rule}`, 'error'])),
    },
    'Example.vue',
  )
  const lines = code.split('\n')
  return messages.map(({ ruleId, message, line, column, endLine, endColumn }) => ({
    rule: ruleId ?? 'none',
    message,
    line,
    column,
    text: endLine === line ? (lines[line - 1] ?? '').slice(column - 1, (endColumn ?? column) - 1) : '(more than one line)',
  }))
}

function declaration(property: string, value: string, selector?: string, atRules: string[] = []): string {
  return JSON.stringify({ property, value, selector, atRules })
}

const BLOCKS = `<script setup lang="ts">
const tone: string = 'calm'
</script>

<template>
  <p :class="tone" style="color: red; gap: 4px">Hei</p>
</template>

<style>
.first { color: blue; }
</style>

<style scoped lang="css">
.second {
  color: green;
  margin: 0 auto
}
@media (forced-colors: active) {
  @supports (display: grid) {
    .third { border-color: CanvasText; }
  }
}
</style>
`

test('a declaration in the second of two style blocks is where it is in the file', () => {
  const found = lint(BLOCKS)
  expect(found).toContainEqual({
    rule: 'probe/declarations',
    message: declaration('color', 'blue', '.first'),
    line: 10,
    column: 10,
    text: 'color: blue',
  })
  expect(found).toContainEqual({
    rule: 'probe/declarations',
    message: declaration('color', 'green', '.second'),
    line: 15,
    column: 3,
    text: 'color: green',
  })
  expect(found).toContainEqual({
    rule: 'probe/declarations',
    message: declaration('margin', '0 auto', '.second'),
    line: 16,
    column: 3,
    text: 'margin: 0 auto',
  })
})

test('a declaration knows the at-rules around it, outermost first', () => {
  expect(lint(BLOCKS)).toContainEqual({
    rule: 'probe/declarations',
    message: declaration('border-color', 'CanvasText', '.third', ['media (forced-colors: active)', 'supports (display: grid)']),
    line: 20,
    column: 14,
    text: 'border-color: CanvasText',
  })
})

test('a declaration in a static style attribute is where it is in the file, and has no selector', () => {
  const found = lint(BLOCKS).filter(({ line }) => line === 6)
  expect(found).toEqual([
    { rule: 'probe/declarations', message: declaration('color', 'red'), line: 6, column: 27, text: 'color: red' },
    { rule: 'probe/declarations', message: declaration('gap', '4px'), line: 6, column: 39, text: 'gap: 4px' },
  ])
})

test('every declaration of the file is visited once', () => {
  expect(lint(BLOCKS)).toHaveLength(6)
})

const SCSS = `<template>
  <div class="card" />
</template>

<style lang="scss">
// A comment CSS does not have.
$gutter: 8px;
.card {
  padding: $gutter;
  &:hover { outline-color: red; }
  .title {
    @media (min-width: 40em) { font-size: 2rem }
  }
}
</style>
`

test('a declaration in a nested rule of an scss block is where it is in the file', () => {
  expect(lint(SCSS)).toEqual([
    { rule: 'probe/declarations', message: declaration('$gutter', '8px'), line: 7, column: 1, text: '$gutter: 8px' },
    { rule: 'probe/declarations', message: declaration('padding', '$gutter', '.card'), line: 9, column: 3, text: 'padding: $gutter' },
    {
      rule: 'probe/declarations',
      message: declaration('outline-color', 'red', '&:hover'),
      line: 10,
      column: 13,
      text: 'outline-color: red',
    },
    {
      rule: 'probe/declarations',
      message: declaration('font-size', '2rem', '.title', ['media (min-width: 40em)']),
      line: 12,
      column: 32,
      text: 'font-size: 2rem',
    },
  ])
})

test('every selector of the style blocks is visited, where it is in the file', () => {
  expect(lint(SCSS, ['selectors'])).toEqual([
    { rule: 'probe/selectors', message: '.card', line: 8, column: 1, text: '.card' },
    { rule: 'probe/selectors', message: '&:hover', line: 10, column: 3, text: '&:hover' },
    { rule: 'probe/selectors', message: '.title', line: 11, column: 3, text: '.title' },
  ])
  expect(lint(BLOCKS, ['selectors']).map(({ message, line }) => [message, line])).toEqual([
    ['.first', 10],
    ['.second', 14],
    ['.third', 20],
  ])
})

const BOUND = `<template>
  <p :style="'color: red; gap: 4px'">Hei</p>
  <p :style="{ marginTop: '4px', 'row-gap': \`2px\`, '--local': 'blue', width: wide, [name]: '1px', opacity: 1 }">Hei</p>
  <p :style="styles">Hei</p>
  <p :style="[{ color: 'red' }]">Hei</p>
  <p v-bind:style="{ WebkitLineClamp: '2' }">Hei</p>
</template>
`

test('a string bound to :style is read as a style attribute is', () => {
  expect(lint(BOUND).filter(({ line }) => line === 2)).toEqual([
    { rule: 'probe/declarations', message: declaration('color', 'red'), line: 2, column: 15, text: 'color: red' },
    { rule: 'probe/declarations', message: declaration('gap', '4px'), line: 2, column: 27, text: 'gap: 4px' },
  ])
})

test('an object bound to :style gives a declaration for each string it writes out, named as CSS names it', () => {
  expect(lint(BOUND).filter(({ line }) => line === 3)).toEqual([
    { rule: 'probe/declarations', message: declaration('margin-top', '4px'), line: 3, column: 16, text: "marginTop: '4px'" },
    { rule: 'probe/declarations', message: declaration('row-gap', '2px'), line: 3, column: 34, text: "'row-gap': `2px`" },
    { rule: 'probe/declarations', message: declaration('--local', 'blue'), line: 3, column: 52, text: "'--local': 'blue'" },
    // A number is read as it is written.
    { rule: 'probe/declarations', message: declaration('opacity', '1'), line: 3, column: 99, text: 'opacity: 1' },
  ])
  expect(lint(BOUND).filter(({ line }) => line === 6)).toEqual([
    {
      rule: 'probe/declarations',
      message: declaration('-webkit-line-clamp', '2'),
      line: 6,
      column: 22,
      text: "WebkitLineClamp: '2'",
    },
  ])
})

test('a name bound to :style is skipped, and the objects of an array are read', () => {
  expect(lint(BOUND).filter(({ line }) => line === 4)).toEqual([])
  expect(lint(BOUND).filter(({ line }) => line === 5)).toEqual([
    { rule: 'probe/declarations', message: declaration('color', 'red'), line: 5, column: 17, text: "color: 'red'" },
  ])
})

const BRANCHES = `<template>
  <p :style="{ color: dark ? '#fff' : '#000', fontWeight: 600, lineHeight: 1.5, gap: tight && '4px', margin: wide || '8px' }">Hei</p>
  <p :style="[base, { color: 'red' }, dark ? { padding: '2px' } : 'margin: 3px', on && 'gap: 5px']">Hei</p>
  <p :style="dark ? 'color: blue' : { color: 'green' }">Hei</p>
  <p :style="{ color: pick(), width: -4, [name]: 1, ...rest, gap: \`\${size}px\`, top: on ? offset : 2 }">Hei</p>
</template>
`

/** What was read on a line: each declaration, and the text of the file it is placed on. */
function readOn(line: number): [string, string][] {
  return lint(BRANCHES)
    .filter((found) => found.line === line)
    .map(({ message, text }) => [message, text])
}

test('both branches of a condition, the right side of a logical expression and a number are read in an object bound to :style', () => {
  expect(readOn(2)).toEqual([
    [declaration('color', '#fff'), "color: dark ? '#fff' : '#000'"],
    [declaration('color', '#000'), "color: dark ? '#fff' : '#000'"],
    [declaration('font-weight', '600'), 'fontWeight: 600'],
    [declaration('line-height', '1.5'), 'lineHeight: 1.5'],
    [declaration('gap', '4px'), "gap: tight && '4px'"],
    [declaration('margin', '8px'), "margin: wide || '8px'"],
  ])
})

test('the elements of an array bound to :style are read, each as what it is', () => {
  expect(readOn(3)).toEqual([
    [declaration('color', 'red'), "color: 'red'"],
    [declaration('padding', '2px'), "padding: '2px'"],
    [declaration('margin', '3px'), 'margin: 3px'],
    [declaration('gap', '5px'), 'gap: 5px'],
  ])
})

test('the branches of a condition bound to :style are read, each as what it is', () => {
  expect(readOn(4)).toEqual([
    [declaration('color', 'blue'), 'color: blue'],
    [declaration('color', 'green'), "color: 'green'"],
  ])
})

test('what only the running application knows is still skipped, and the branch beside it is read', () => {
  expect(readOn(5)).toEqual([[declaration('top', '2'), 'top: on ? offset : 2']])
})

test('a part of a value in a branch or a number is where it is in the file', () => {
  expect(lint(BRANCHES, ['lastWords']).filter(({ line }) => line === 2).map(({ message, text }) => [message, text])).toEqual([
    ['#fff', '#fff'],
    ['#000', '#000'],
    ['600', '600'],
    ['1.5', '1.5'],
    ['4px', '4px'],
    ['8px', '8px'],
  ])
})

// `constructor` is a property of every object, and is not a language.
test('a style block in a language named like a property of an object is a language that is not read', () => {
  expect(lint('<template>\n  <p>Hei</p>\n</template>\n\n<style lang="constructor">\n.a { color: red; }\n</style>\n')).toEqual([
    {
      rule: 'probe/declarations',
      message: 'Cannot check this style block: `lang="constructor"` is not a language the guardrails read. They read CSS and SCSS.',
      line: 5,
      column: 1,
      text: '<style lang="constructor">',
    },
  ])
})

// The text of an attribute is not the text of the file when it has a character reference in it,
// so a place inside it cannot be counted out. The declaration is then placed on the whole value.
test('a declaration in an attribute with a character reference is placed on the attribute value', () => {
  const found = lint('<template>\n  <p style="font-family: &quot;Inter&quot;">Hei</p>\n</template>\n')
  expect(found).toEqual([
    {
      rule: 'probe/declarations',
      message: declaration('font-family', '"Inter"'),
      line: 2,
      column: 12,
      text: '"font-family: &quot;Inter&quot;"',
    },
  ])
})

const LESS = `<template>
  <p>Hei</p>
</template>

<style lang="less">
.a { .mixin(); color: red; }
</style>

<style>
.b { color: blue; }
</style>
`

test('a style block in a language that is not read gives one problem, and the other blocks are still read', () => {
  expect(lint(LESS)).toEqual([
    {
      rule: 'probe/declarations',
      message: 'Cannot check this style block: `lang="less"` is not a language the guardrails read. They read CSS and SCSS.',
      line: 5,
      column: 1,
      text: '<style lang="less">',
    },
    { rule: 'probe/declarations', message: declaration('color', 'blue', '.b'), line: 10, column: 6, text: 'color: blue' },
  ])
})

const BROKEN = `<template>
  <p>Hei</p>
</template>

<style>
.a { color: red; }
.b { color: blue;
</style>
`

test('a style block that cannot be parsed gives one problem that says where the error is in the file', () => {
  expect(lint(BROKEN)).toEqual([
    {
      rule: 'probe/declarations',
      message: 'Cannot check this style block: it could not be parsed (Unclosed block at line 7, column 1).',
      line: 5,
      column: 1,
      text: '<style>',
    },
  ])
})

test('a block that cannot be checked is reported once, by the first rule that reads the styles', () => {
  for (const code of [LESS, BROKEN]) {
    const problems = lint(code, ['declarations', 'selectors']).filter(({ message }) =>
      message.startsWith('Cannot check this style block:'),
    )
    expect(problems).toHaveLength(1)
  }
})

test('a style attribute that cannot be parsed gives one problem on the attribute value', () => {
  expect(lint('<template>\n  <p style="color: red; }">Hei</p>\n</template>\n')).toEqual([
    {
      rule: 'probe/declarations',
      message: 'Cannot check this style block: the inline style could not be parsed (Unexpected }).',
      line: 2,
      column: 12,
      text: '"color: red; }"',
    },
  ])
})

test('a file with no styles and a file that is not a Vue component have no declarations', () => {
  expect(lint('<template>\n  <p>Hei</p>\n</template>\n', ['declarations', 'selectors'])).toEqual([])
  const messages = new Linter().verify('export const a = 1\n', {
    files: ['**/*.ts'],
    languageOptions: { parser: tsParser },
    plugins: { probe: { rules: { declarations, selectors } } },
    rules: { 'probe/declarations': 'error', 'probe/selectors': 'error' },
  }, 'plain.ts')
  expect(messages).toEqual([])
})

const VALUES = `<template>
  <p style="margin: 0 4px; gap:8px">Hei</p>
  <p :style="'padding: 0 2px'">Hei</p>
  <p :style="{ marginTop: '1px 3px', 'row-gap': \`0 5px\` }">Hei</p>
</template>

<style>
.a { margin :  0
    6px  !important; }
.b { padding: 0 /* none */ 7px; }
</style>
`

test('a part of a value is where it is in the file, in a block, an attribute, a bound string and a bound object', () => {
  expect(lint(VALUES, ['lastWords']).map(({ message, line, column, text }) => ({ message, line, column, text }))).toEqual([
    { message: '4px', line: 2, column: 23, text: '4px' },
    { message: '8px', line: 2, column: 32, text: '8px' },
    { message: '2px', line: 3, column: 26, text: '2px' },
    { message: '3px', line: 4, column: 32, text: '3px' },
    { message: '5px', line: 4, column: 52, text: '5px' },
    { message: '6px', line: 9, column: 5, text: '6px' },
    // A value with a comment in it is not written in the file as the declaration has it.
    { message: '7px', line: 10, column: 6, text: 'padding: 0 /* none */ 7px' },
  ])
})

test('a part of a value that cannot be placed is where the declaration is', () => {
  const found = lint('<template>\n  <p style="font-family: &quot;Inter&quot;, serif">Hei</p>\n</template>\n', ['lastWords'])
  expect(found).toEqual([
    { rule: 'probe/lastWords', message: 'serif', line: 2, column: 12, text: '"font-family: &quot;Inter&quot;, serif"' },
  ])
})
