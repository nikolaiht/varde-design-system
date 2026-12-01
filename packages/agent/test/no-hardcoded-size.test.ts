import tsParser from '@typescript-eslint/parser'
import { RuleTester } from 'eslint'
import { describe, it } from 'vitest'
import vueParser from 'vue-eslint-parser'
import { noHardcodedColor } from '../src/guardrails/rules/no-hardcoded-color.ts'
import { noHardcodedSize } from '../src/guardrails/rules/no-hardcoded-size.ts'
import { loadTokens } from '../src/tokens/tokens.ts'
import { at, block, paragraph, tokens } from './guardrail-fixtures.ts'

RuleTester.describe = describe
RuleTester.it = it
RuleTester.itOnly = it.only

const END = ' Read more: MCP tool `search_tokens`, or `npx varde tokens <words>`.'
const WHY = 'A hard-coded size falls outside the spacing and type scale, so screens stop lining up with each other.'

/** The whole message for a hard-coded size in a property. */
function message(size: string, property: string, instead: string): string {
  return `Hard-coded size \`${size}\` in \`${property}\`. ${WHY} Use instead: ${instead}${END}`
}

/** The whole message for a hard-coded font weight. */
function weightMessage(weight: string, property: string, instead: string): string {
  return `Hard-coded font weight \`${weight}\` in \`${property}\`. ${WHY} Use instead: ${instead}${END}`
}

const NEAR_4 = '`var(--vd-space-xs)` (4px) or `var(--vd-space-2xs)` (2px).'
const NEAR_8 = '`var(--vd-space-s)` (8px) or `var(--vd-space-xs)` (4px).'
const NEAR_16 = '`var(--vd-space-m)` (16px) or `var(--vd-space-l)` (24px).'
const NEAR_15 = '`var(--vd-space-m)` (16px) or `var(--vd-space-s)` (8px).'
const SPACE_ANY = 'The spacing token that fits the purpose, such as `var(--vd-space-2xs)` (2px) or `var(--vd-space-xs)` (4px).'
const LINE_HEIGHT_ANY =
  'The line height token that fits the purpose, such as `var(--vd-line-height-tight)` (1.2) or `var(--vd-line-height-base)` (1.5).'
const NO_LETTER_SPACING =
  'No value: Varde has no token for `letter-spacing`, so remove the declaration. If the design asks for it, say so in your final message.'

const tester = new RuleTester({
  files: ['**/*.vue'],
  languageOptions: { parser: vueParser, parserOptions: { parser: tsParser } },
})

const filename = 'Example.vue'

/** An invalid case whose problems are each on a stretch of the code, in the order they are reported. */
function invalid(name: string, code: string, errors: { on: string; nth?: number; message: string }[]) {
  return { name, code, filename, errors: errors.map(({ on, nth, message }) => ({ message, ...at(code, on, nth) })) }
}

tester.run('no-hardcoded-size', noHardcodedSize(tokens), {
  valid: [
    {
      name: 'a token is not a hard-coded size',
      code: block(
        '.a { padding: var(--vd-space-m) var(--vd-space-s); border-radius: var(--vd-radius-m); font-size: var(--vd-font-size-m); line-height: var(--vd-line-height-base); font-weight: var(--vd-font-weight-bold); }',
      ),
    },
    { name: 'zero is not a size of the scale, with or without a unit', code: block('.a { margin: 0; padding: 0px 0rem; gap: -0; line-height: 0; }') },
    {
      name: 'a percentage is relative to something else',
      code: block('.a { padding: 5% 10%; border-radius: 50%; font-size: 120%; line-height: 150%; }'),
    },
    { name: 'auto is not a size', code: block('.a { margin: 0 auto; margin-inline: auto; scroll-padding: auto; }') },
    {
      name: 'inherit and the other global keywords are not sizes',
      code: block('.a { margin: inherit; padding: initial; gap: unset; font-size: revert; line-height: revert-layer; font-weight: inherit; font: inherit; }\n.b { font-weight: INITIAL; }\n.c { font-weight: unset; }\n.d { font-weight: revert; }\n.e { font-weight: revert-layer; }'),
    },
    {
      name: 'what is inside var() is not read, its fallback included',
      code: block('.a { padding: var(--local, 4px); font-weight: var(--weight, 600); line-height: var(--leading, 1.4); }'),
    },
    {
      name: '1px inside a calc() that also has a token is a correction for a border',
      code: block('.a { padding: calc(var(--vd-space-m) - 1px); margin: calc(-1px + var(--vd-space-s)) calc((var(--vd-space-s) - 1px) / 2); }'),
    },
    {
      name: 'a property that is not on the list is not checked',
      code: block(
        '.a { width: 100px; max-inline-size: 40rem; inset: 4px; border-width: 2px; border: 1px solid; top: 3px; block-size: 2em; outline-offset: 2px; flex-basis: 10rem; grid-template-columns: 12rem 1fr; --local: 4px; }',
      ),
    },
    { name: 'a keyword of line-height or font-size is not a size', code: block('.a { line-height: normal; font-size: larger; letter-spacing: normal; }') },
    { name: 'a weight in the font shorthand is not read', code: block('.a { font: 500 var(--vd-font-size-m) / var(--vd-line-height-base) sans-serif; }') },
    { name: 'a variable of scss is not a size', code: block('$gutter: 8px;\n.a { padding: $gutter; font-weight: $weight; }', ' lang="scss"') },
    { name: 'a value only the running application knows is not read', code: paragraph(':style="{ padding: p }"') },
    {
      name: 'a descriptor of @font-face is not a style of a component',
      code: block('@font-face { font-family: "Varde Sans"; font-weight: 400 700; line-height: 1; src: url(a.woff2); }', ''),
    },
    { name: 'a descriptor of @page is not a style of a component', code: block('@page :first { margin: 2cm; padding: 4px; }', '') },
    { name: 'a descriptor of @counter-style is not a style of a component', code: block('@counter-style stars { system: cyclic; symbols: "*"; padding: 4px; }', '') },
    { name: 'a descriptor of @property is not a style of a component', code: block('@property --gap { syntax: "<length>"; inherits: false; initial-value: 4px; gap: 4px; }', '') },
    { name: 'a descriptor of @font-palette-values is not a style of a component', code: block('@font-palette-values --warm { font-family: Bixa; font-weight: 400; }', '') },
  ].map((test) => ({ ...test, filename })),
  invalid: [
    invalid('two sizes in one value are two findings, each where it is', block('.a {\n  padding: 4px 8px;\n}'), [
      { on: '4px', message: message('4px', 'padding', NEAR_4) },
      { on: '8px', message: message('8px', 'padding', NEAR_8) },
    ]),
    {
      name: 'a size is where it is in the file',
      code: block('.here {\n  padding: 4px 8px;\n}'),
      filename,
      errors: [
        { message: message('4px', 'padding', NEAR_4), line: 7, column: 12, endLine: 7, endColumn: 15 },
        { message: message('8px', 'padding', NEAR_8), line: 7, column: 16, endLine: 7, endColumn: 19 },
      ],
    },
    invalid(
      'the margin, padding and gap properties take a spacing token',
      block(
        '.a { margin-top: 1rem; }\n.b { padding-inline: 15px; }\n.c { gap: 15px; }\n.d { row-gap: 15px; }\n.e { column-gap: 15px; }\n.f { scroll-margin-top: 15px; }\n.g { scroll-padding: 15px; }',
      ),
      [
        { on: '1rem', message: message('1rem', 'margin-top', NEAR_16) },
        { on: '15px', nth: 0, message: message('15px', 'padding-inline', NEAR_15) },
        { on: '15px', nth: 1, message: message('15px', 'gap', NEAR_15) },
        { on: '15px', nth: 2, message: message('15px', 'row-gap', NEAR_15) },
        { on: '15px', nth: 3, message: message('15px', 'column-gap', NEAR_15) },
        { on: '15px', nth: 4, message: message('15px', 'scroll-margin-top', NEAR_15) },
        { on: '15px', nth: 5, message: message('15px', 'scroll-padding', NEAR_15) },
      ],
    ),
    invalid(
      'border-radius and the corner properties take a radius token',
      block('.a { border-radius: 6px; }\n.b { border-top-left-radius: 998px; }\n.c { border-end-start-radius: 6px; }'),
      [
        { on: '6px', nth: 0, message: message('6px', 'border-radius', '`var(--vd-radius-m)` (8px) or `var(--vd-radius-s)` (4px).') },
        {
          on: '998px',
          message: message('998px', 'border-top-left-radius', '`var(--vd-radius-full)` (999px) or `var(--vd-radius-m)` (8px).'),
        },
        {
          on: '6px',
          nth: 1,
          message: message('6px', 'border-end-start-radius', '`var(--vd-radius-m)` (8px) or `var(--vd-radius-s)` (4px).'),
        },
      ],
    ),
    invalid('font-size takes a font size token', block('.a { font-size: 14px; }'), [
      { on: '14px', message: message('14px', 'font-size', '`var(--vd-font-size-s)` (14px) or `var(--vd-font-size-m)` (16px).') },
    ]),
    invalid('a number without a unit in line-height takes a line height token', block('.a { line-height: 1.4; }\n.b { line-height: 1; }'), [
      { on: '1.4', message: message('1.4', 'line-height', '`var(--vd-line-height-base)` (1.5) or `var(--vd-line-height-tight)` (1.2).') },
      // The first `1` in the code is the start of `1.4`.
      { on: '1', nth: 1, message: message('1', 'line-height', '`var(--vd-line-height-tight)` (1.2) or `var(--vd-line-height-base)` (1.5).') },
    ]),
    invalid('a length in line-height cannot be compared with the line heights', block('.a { line-height: 24px; }'), [
      { on: '24px', message: message('24px', 'line-height', LINE_HEIGHT_ANY) },
    ]),
    invalid('letter-spacing has no token to take', block('.a { letter-spacing: 0.5px; }'), [
      { on: '0.5px', message: message('0.5px', 'letter-spacing', NO_LETTER_SPACING) },
    ]),
    invalid(
      'a number or a keyword in font-weight takes a font weight token',
      block('.a { font-weight: bold; }\n.b { font-weight: 600; }\n.c { font-weight: Normal; }\n.d { font-weight: bolder; }'),
      [
        {
          on: 'bold',
          message: weightMessage('bold', 'font-weight', '`var(--vd-font-weight-bold)` (700) or `var(--vd-font-weight-medium)` (500).'),
        },
        {
          on: '600',
          message: weightMessage('600', 'font-weight', '`var(--vd-font-weight-bold)` (700) or `var(--vd-font-weight-medium)` (500).'),
        },
        {
          on: 'Normal',
          message: weightMessage('Normal', 'font-weight', '`var(--vd-font-weight-regular)` (400) or `var(--vd-font-weight-medium)` (500).'),
        },
        {
          on: 'bolder',
          nth: 0,
          message: weightMessage(
            'bolder',
            'font-weight',
            'The font weight token that fits the purpose, such as `var(--vd-font-weight-regular)` (400) or `var(--vd-font-weight-medium)` (500).',
          ),
        },
      ],
    ),
    invalid('the lengths of the font shorthand are a font size and, after the slash, a line height', block('.a { font: italic 500 13px/20px Georgia, serif; }'), [
      { on: '13px', message: message('13px', 'font', '`var(--vd-font-size-s)` (14px) or `var(--vd-font-size-m)` (16px).') },
      { on: '20px', message: message('20px', 'font', LINE_HEIGHT_ANY) },
    ]),
    invalid('a negative size takes a token turned negative', block('.a { margin-inline: -8px; }'), [
      {
        on: '-8px',
        message: message('-8px', 'margin-inline', '`calc(-1 * var(--vd-space-s))` (-8px) or `calc(-1 * var(--vd-space-xs))` (-4px).'),
      },
    ]),
    invalid('the units a size is written in', block('.a { margin: 1em 2pt 3ch 4ex; padding: 5vw 6vh 7dvh 8vmin; }'), [
      { on: '1em', message: message('1em', 'margin', SPACE_ANY) },
      { on: '2pt', message: message('2pt', 'margin', SPACE_ANY) },
      { on: '3ch', message: message('3ch', 'margin', SPACE_ANY) },
      { on: '4ex', message: message('4ex', 'margin', SPACE_ANY) },
      { on: '5vw', message: message('5vw', 'padding', SPACE_ANY) },
      { on: '6vh', message: message('6vh', 'padding', SPACE_ANY) },
      { on: '7dvh', message: message('7dvh', 'padding', SPACE_ANY) },
      { on: '8vmin', message: message('8vmin', 'padding', SPACE_ANY) },
    ]),
    invalid(
      'a size inside calc() and the other functions',
      block('.a { padding: calc(100% - 1px); }\n.b { padding: calc(var(--vd-space-m) + 2px); }\n.c { gap: clamp(4px, 2vw, var(--vd-space-m)); }\n.d { margin: calc(var(--local) - 1px); }'),
      [
        { on: '1px', nth: 0, message: message('1px', 'padding', '`var(--vd-space-2xs)` (2px) or `var(--vd-space-xs)` (4px).') },
        { on: '2px', message: message('2px', 'padding', '`var(--vd-space-2xs)` (2px) or `var(--vd-space-xs)` (4px).') },
        { on: '4px', message: message('4px', 'gap', NEAR_4) },
        { on: '2vw', message: message('2vw', 'gap', SPACE_ANY) },
        { on: '1px', nth: 1, message: message('1px', 'margin', '`var(--vd-space-2xs)` (2px) or `var(--vd-space-xs)` (4px).') },
      ],
    ),
    invalid('a declaration inside @keyframes is a style of a component', block('@keyframes grow {\n  from { padding: 4px; }\n  to { padding: var(--vd-space-m); }\n}'), [
      { on: '4px', message: message('4px', 'padding', NEAR_4) },
    ]),
    invalid('a number in an object bound to :style', paragraph(':style="{ fontWeight: 600, lineHeight: 1.4 }"'), [
      {
        on: '600',
        message: weightMessage('600', 'font-weight', '`var(--vd-font-weight-bold)` (700) or `var(--vd-font-weight-medium)` (500).'),
      },
      { on: '1.4', message: message('1.4', 'line-height', '`var(--vd-line-height-base)` (1.5) or `var(--vd-line-height-tight)` (1.2).') },
    ]),
    invalid('in both branches of a condition in an object bound to :style', paragraph(':style="{ padding: tight ? \'4px\' : \'8px\' }"'), [
      { on: '4px', message: message('4px', 'padding', NEAR_4) },
      { on: '8px', message: message('8px', 'padding', NEAR_8) },
    ]),
    invalid('a length too large to be a number cannot be compared with the scale', block(`.a { gap: ${'9'.repeat(400)}px; }`), [
      { on: `${'9'.repeat(400)}px`, message: message(`${'9'.repeat(400)}px`, 'gap', SPACE_ANY) },
    ]),
    invalid('a size beside a token', block('.a { padding: var(--vd-space-m) 4px; }'), [{ on: '4px', message: message('4px', 'padding', NEAR_4) }]),
    invalid('in a nested rule of an scss block', block('.a {\n  .b { gap: 4px; }\n}', ' lang="scss"'), [
      { on: '4px', message: message('4px', 'gap', NEAR_4) },
    ]),
    invalid('in a static style attribute', paragraph('style="color: red; padding: 4px"'), [
      { on: '4px', message: message('4px', 'padding', NEAR_4) },
    ]),
    invalid('in a string bound to :style', paragraph(':style="\'padding: 4px\'"'), [{ on: '4px', message: message('4px', 'padding', NEAR_4) }]),
    invalid('in an object bound to :style', paragraph(':style="{ paddingTop: \'4px\', fontWeight: \'bold\' }"'), [
      { on: '4px', message: message('4px', 'padding-top', NEAR_4) },
      {
        on: 'bold',
        message: weightMessage('bold', 'font-weight', '`var(--vd-font-weight-bold)` (700) or `var(--vd-font-weight-medium)` (500).'),
      },
    ]),
  ],
})

tester.run('no-hardcoded-size with no tokens', noHardcodedSize([]), {
  valid: [],
  invalid: [
    invalid('there is no token to name', block('.a { gap: 4px; }'), [{ on: '4px', message: message('4px', 'gap', 'A token of `@varde/tokens`.') }]),
  ],
})

tester.run('no-hardcoded-size with the tokens of the tokens package', noHardcodedSize(loadTokens()), {
  valid: [],
  invalid: [
    invalid('15px is nearest the 16px of the scale', block('.a { gap: 15px; }'), [
      { on: '15px', message: message('15px', 'gap', '`var(--vd-space-m)` (16px) or `var(--vd-space-s)` (8px).') },
    ]),
  ],
})

// `border: 1px solid #ccc` has a width, which is not checked, and a colour, which is.
const border = block('.a { border: 1px solid #ccc; }')

tester.run('no-hardcoded-size on a border shorthand', noHardcodedSize(tokens), {
  valid: [{ name: 'the width of a border is not a size of the scale', code: border, filename }],
  invalid: [],
})

tester.run('no-hardcoded-color on a border shorthand', noHardcodedColor(tokens), {
  valid: [],
  invalid: [{ name: 'the colour of a border is one finding', code: border, filename, errors: 1 }],
})
