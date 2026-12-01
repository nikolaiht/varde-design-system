import tsParser from '@typescript-eslint/parser'
import type { TokenEntry } from '@varde/tokens'
import { RuleTester } from 'eslint'
import { describe, it } from 'vitest'
import vueParser from 'vue-eslint-parser'
import { noUnknownToken } from '../src/guardrails/rules/no-unknown-token.ts'
import { loadTokens } from '../src/tokens/tokens.ts'
import { at } from './guardrail-fixtures.ts'

RuleTester.describe = describe
RuleTester.it = it
RuleTester.itOnly = it.only

function token(name: string): TokenEntry {
  return { name, cssVar: `--vd-${name}`, type: 'dimension', description: `The ${name} token.`, value: { light: '0', dark: '0' } }
}

const tokens = ['color-text-default', 'space-s', 'space-m', 'space-l', 'radius-m'].map(token)

/** The whole message for a custom property that is not a token, and the tokens nearest to it. */
function message(name: string, nearest: string): string {
  return `Unknown custom property \`${name}\`. This custom property does not exist, so the declaration falls back to nothing or to an inherited value. Use instead: ${nearest} Read more: MCP tool \`search_tokens\`, or \`npx varde tokens <words>\`.`
}

const NEAR_SPACE = '`var(--vd-space-m)`, `var(--vd-space-s)` or `var(--vd-space-l)`.'

const tester = new RuleTester({
  files: ['**/*.vue'],
  languageOptions: { parser: vueParser, parserOptions: { parser: tsParser } },
})

const filename = 'Example.vue'

tester.run('no-unknown-token', noUnknownToken(tokens), {
  valid: [
    '<template>\n  <p>Hei</p>\n</template>\n\n<style scoped>\n.a { gap: var(--vd-space-m); color: var(--vd-color-text-default, black); }\n</style>\n',
    '<template>\n  <p style="gap: var(--vd-space-s)" :style="{ borderRadius: \'var(--vd-radius-m)\' }">Hei</p>\n</template>\n',
    // A custom property the file declares itself is the file's own, whatever its name.
    '<template>\n  <p>Hei</p>\n</template>\n\n<style scoped>\n.a { --vd-local: 4px; }\n.a > .b { margin: var(--vd-local); }\n</style>\n',
    '<template>\n  <p :style="{ \'--vd-local\': \'4px\' }">Hei</p>\n</template>\n\n<style scoped>\np { margin: var(--vd-local); }\n</style>\n',
    '<template>\n  <p>Hei</p>\n</template>\n\n<style>\n@property --vd-angle { syntax: "<angle>"; inherits: false; initial-value: 0deg; }\n.a { rotate: var(--vd-angle); }\n</style>\n',
    // The name is declared by the key, whatever the value turns out to be.
    '<template>\n  <p :style="{ \'--vd-local\': size }">Hei</p>\n</template>\n\n<style scoped>\np { margin: var(--vd-local); }\n</style>\n',
    '<template>\n  <p :style="[on && { \'--vd-local\': on ? size : other }]">Hei</p>\n</template>\n\n<style scoped>\np { margin: var(--vd-local); }\n</style>\n',
    // A name that SCSS puts together is not known until it is compiled.
    '<template>\n  <p>Hei</p>\n</template>\n\n<style lang="scss">\n@each $size in s, m { .gap-#{$size} { gap: var(--vd-space-#{$size}); } }\n</style>\n',
    // Only the names of Varde are Varde's to check.
    '<template>\n  <p>Hei</p>\n</template>\n\n<style scoped>\n.a { color: var(--other); gap: var(--vdx-space); margin: var(--VD-space-m); }\n</style>\n',
    '<template>\n  <p :style="{ gap: size }">Hei</p>\n</template>\n',
  ].map((code) => ({ code, filename })),
  invalid: [
    {
      name: 'in a style block',
      code: '<template>\n  <p>Hei</p>\n</template>\n\n<style scoped>\n.a {\n  gap: var(--vd-space-medium);\n}\n</style>\n',
      filename,
      errors: [{ message: message('--vd-space-medium', NEAR_SPACE), line: 7, column: 8, endLine: 7, endColumn: 30 }],
    },
    {
      name: 'in a static style attribute',
      code: '<template>\n  <p style="color: red; gap: var(--vd-space-medium)">Hei</p>\n</template>\n',
      filename,
      errors: [{ message: message('--vd-space-medium', NEAR_SPACE), line: 2, column: 30, endLine: 2, endColumn: 52 }],
    },
    {
      name: 'in an object bound to :style',
      code: '<template>\n  <p :style="{ gap: \'var(--vd-space-medium)\' }">Hei</p>\n</template>\n',
      filename,
      errors: [{ message: message('--vd-space-medium', NEAR_SPACE), line: 2, column: 22, endLine: 2, endColumn: 44 }],
    },
    {
      name: 'two unknown names in one value are two findings, each where its var() is',
      code: '<template>\n  <p>Hei</p>\n</template>\n\n<style lang="scss">\n.a {\n  .b { margin: var(--vd-space-medium) var(--vd-radius-n, var(--vd-space-m)); }\n}\n</style>\n',
      filename,
      errors: [
        { message: message('--vd-space-medium', NEAR_SPACE), line: 7, column: 16, endLine: 7, endColumn: 38 },
        {
          message: message('--vd-radius-n', '`var(--vd-radius-m)`, `var(--vd-space-s)` or `var(--vd-space-m)`.'),
          line: 7,
          column: 39,
          endLine: 7,
          endColumn: 76,
        },
      ],
    },
    {
      name: 'the same unknown name twice in one value is two findings, each where its var() is',
      code: '<template>\n  <p>Hei</p>\n</template>\n\n<style>\n.a { margin: var(--vd-space-medium) var(--vd-space-medium); }\n</style>\n',
      filename,
      errors: [
        { message: message('--vd-space-medium', NEAR_SPACE), line: 6, column: 14, endLine: 6, endColumn: 36 },
        { message: message('--vd-space-medium', NEAR_SPACE), line: 6, column: 37, endLine: 6, endColumn: 59 },
      ],
    },
    {
      name: 'in the fallback of another custom property, and in the value of one',
      code: '<template>\n  <p>Hei</p>\n</template>\n\n<style>\n.a { --gap: var(--vd-space-medium); color: VAR( --other, var(--vd-space-medium) ); }\n</style>\n',
      filename,
      errors: [
        { message: message('--vd-space-medium', NEAR_SPACE), line: 6, column: 13, endLine: 6, endColumn: 35 },
        { message: message('--vd-space-medium', NEAR_SPACE), line: 6, column: 58, endLine: 6, endColumn: 80 },
      ],
    },
    (() => {
      const code = '<template>\n  <p :style="{ gap: tight ? \'var(--vd-space-small)\' : \'var(--vd-space-m)\' }">Hei</p>\n</template>\n'
      return {
        name: 'in a branch of a condition in an object bound to :style',
        code,
        filename,
        errors: [
          {
            message: message('--vd-space-small', '`var(--vd-space-s)`, `var(--vd-space-m)` or `var(--vd-space-l)`.'),
            ...at(code, 'var(--vd-space-small)'),
          },
        ],
      }
    })(),
    (() => {
      const code = '<template>\n  <p>Hei</p>\n</template>\n\n<style>\n.a {\n  margin: var(--vd-space-medium)\n    var(--vd-radius-n);\n}\n</style>\n'
      return {
        name: 'in a value written over two lines, each is on its own line',
        code,
        filename,
        errors: [
          { message: message('--vd-space-medium', NEAR_SPACE), ...at(code, 'var(--vd-space-medium)') },
          {
            message: message('--vd-radius-n', '`var(--vd-radius-m)`, `var(--vd-space-s)` or `var(--vd-space-m)`.'),
            line: 8,
            column: 5,
            endLine: 8,
            endColumn: 23,
          },
        ],
      }
    })(),
    (() => {
      const code = '<template>\n  <p style="gap: var(--vd-space-medium); font-family: &quot;Inter&quot;">Hei</p>\n</template>\n'
      return {
        name: 'in a style attribute whose text is not the text of the file, on the attribute value',
        code,
        filename,
        errors: [
          {
            message: message('--vd-space-medium', NEAR_SPACE),
            ...at(code, '"gap: var(--vd-space-medium); font-family: &quot;Inter&quot;"'),
          },
        ],
      }
    })(),
    {
      name: 'a style block that cannot be checked is a problem of the rule',
      code: '<template>\n  <p>Hei</p>\n</template>\n\n<style lang="stylus">\n.a\n  gap var(--vd-space-medium)\n</style>\n',
      filename,
      errors: [
        {
          message: 'Cannot check this style block: `lang="stylus"` is not a language the guardrails read. They read CSS and SCSS.',
          line: 5,
          column: 1,
          endLine: 5,
          endColumn: 22,
        },
      ],
    },
  ],
})

tester.run('no-unknown-token with one token', noUnknownToken([token('space-m')]), {
  valid: [],
  invalid: [
    {
      code: '<template>\n  <p style="gap: var(--vd-gap)">Hei</p>\n</template>\n',
      filename,
      errors: [{ message: message('--vd-gap', '`var(--vd-space-m)`.'), line: 2, column: 18, endLine: 2, endColumn: 31 }],
    },
  ],
})

// Every token there is, each used once, in one style block.
const everyToken = loadTokens()
  .map((entry) => `  --use-${entry.name}: var(${entry.cssVar});`)
  .join('\n')

tester.run('no-unknown-token with the tokens of the tokens package', noUnknownToken(loadTokens()), {
  valid: [{ code: `<template>\n  <p>Hei</p>\n</template>\n\n<style>\n.a {\n${everyToken}\n}\n</style>\n`, filename }],
  invalid: [
    {
      code: '<template>\n  <p style="gap: var(--vd-space-medium)">Hei</p>\n</template>\n',
      filename,
      errors: 1,
    },
  ],
})
