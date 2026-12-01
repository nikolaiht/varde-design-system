import tsParser from '@typescript-eslint/parser'
import { RuleTester } from 'eslint'
import { describe, it } from 'vitest'
import vueParser from 'vue-eslint-parser'
import { noHardcodedColor } from '../src/guardrails/rules/no-hardcoded-color.ts'
import { loadTokens } from '../src/tokens/tokens.ts'
import { at, block, paragraph, tokens } from './guardrail-fixtures.ts'

RuleTester.describe = describe
RuleTester.it = it
RuleTester.itOnly = it.only

const END =
  ' Read more: MCP tool `search_tokens`, or `npx varde tokens <words>`.'
const WHY = 'A hard-coded colour does not change with the theme and has no checked contrast.'

/** The whole message for a hard-coded colour in a property. */
function message(colour: string, property: string, instead: string): string {
  return `Hard-coded colour \`${colour}\` in \`${property}\`. ${WHY} Use instead: ${instead}${END}`
}

/** The whole message for a system colour that is not in a forced-colours media query. */
function systemMessage(colour: string, property: string, instead: string): string {
  return `System colour \`${colour}\` in \`${property}\`, outside \`@media (forced-colors: active)\`. ${WHY} Use instead: ${instead}${END}`
}

const TEXT_WHITE = '`var(--vd-color-text-on-action)` (#ffffff) or `var(--vd-color-text-on-danger)` (#ffffff).'
const TEXT_BLACK = '`var(--vd-color-text-default)` (#23211c) or `var(--vd-color-text-subtle)` (#676257).'
const TEXT_ANY =
  'The text colour token that fits the purpose, such as `var(--vd-color-text-default)` (#23211c) or `var(--vd-color-text-subtle)` (#676257).'
const SURFACE_WHITE = '`var(--vd-color-surface-raised)` (#ffffff) or `var(--vd-color-surface-default)` (#f8f7f3).'
const BORDER_GREY = '`var(--vd-color-border-default)` (#cdc9bd) or `var(--vd-color-border-strong)` (#858073).'
const ANY_GREEN = '`var(--vd-color-border-action)` (#1f5a3b) or `var(--vd-color-surface-action)` (#1f5a3b).'

const tester = new RuleTester({
  files: ['**/*.vue'],
  languageOptions: { parser: vueParser, parserOptions: { parser: tsParser } },
})

const filename = 'Example.vue'

/** An invalid case whose problems are each on a stretch of the code, in the order they are reported. */
function invalid(name: string, code: string, errors: { on: string; nth?: number; message: string }[]) {
  return { name, code, filename, errors: errors.map(({ on, nth, message }) => ({ message, ...at(code, on, nth) })) }
}

tester.run('no-hardcoded-color', noHardcodedColor(tokens), {
  valid: [
    {
      name: 'a token is not a hard-coded colour',
      code: block('.a { color: var(--vd-color-text-default); border: 1px solid var(--vd-color-border-default); }'),
    },
    {
      name: 'transparent and currentColor are not colours of their own',
      code: block('.a { background: transparent; color: currentColor; fill: currentcolor; border-color: TRANSPARENT; }'),
    },
    {
      name: 'inherit, initial, unset and revert are not colours',
      code: block('.a { color: inherit; background-color: initial; border-color: unset; outline-color: revert; }'),
    },
    {
      name: 'what is inside url() is an address',
      code: block('.a { background: url(img/red.png); mask-image: url(#fff); list-style-image: URL("blue.svg"); }'),
    },
    {
      name: 'what is inside a string is text',
      code: block('.a { quotes: "red" "#fff"; }\n.a::after { content: \'rgb(0, 0, 0)\'; }'),
    },
    { name: 'a word in grid-area names an area', code: block('.a { grid-area: tan; }') },
    { name: 'a word in grid-template-areas names an area', code: block('.a { grid-template-areas: red blue; }') },
    { name: 'a word in animation-name names an animation', code: block('.a { animation-name: gold; }') },
    { name: 'a word in font-family names a typeface', code: block('.a { font-family: Linen, Tan, sans-serif; }') },
    { name: 'a word in content is not a colour', code: block('.a::before { content: counter(red) attr(tan); }') },
    {
      name: 'a word in a counter property names a counter',
      code: block('.a { counter-reset: red 0; counter-increment: tan; counter-set: gold 2; }'),
    },
    { name: 'a word in will-change names a property', code: block('.a { will-change: azure; }') },
    { name: 'a word in the animation shorthand names an animation', code: block('.a { animation: gold 1s ease-in infinite; }') },
    { name: 'a system colour keyword in the animation shorthand names an animation', code: block('.a { animation: highlight 1s; }') },
    { name: 'a word in the transition shorthand names a property', code: block('.a { transition: tan 1s, canvas 2s; }') },
    { name: 'a word in the font shorthand names a typeface', code: block('.a { font: 1rem/1.5 Linen, Tan, serif; }') },
    {
      name: 'a word in a grid placement property names a line or an area',
      code: block('.a { grid-row: tan; grid-column: gold / span 2; grid-row-start: red; grid-row-end: blue; grid-column-start: snow; grid-column-end: plum; }'),
    },
    { name: 'a word in grid-template and grid names an area or a line', code: block('.a { grid-template: [tan] 1fr / auto; grid: [gold] 1fr / auto-flow; }') },
    { name: 'a word in container and container-name names a container', code: block('.a { container: tan / inline-size; }\n.b { container-name: gold; }') },
    { name: 'a word in list-style names a counter style', code: block('.a { list-style: tan inside; }') },
    {
      name: 'a colour made only from tokens, transparent and currentColor is not hard-coded',
      code: block(
        '.a { color: color-mix(in srgb, var(--vd-color-text-default) 50%, transparent); }\n.b { border-color: rgb(from var(--vd-color-border-default) r g b / 50%); }\n.c { background: COLOR-MIX(in oklab, currentColor, var(--vd-color-surface-default) 20%); }\n.d { color: oklch(from var(--vd-color-text-default) l c h); }\n.e { color: color-mix(in srgb, color-mix(in srgb, var(--vd-color-text-default), transparent), currentcolor); }',
      ),
    },
    {
      name: 'a system colour in a media query that requires forced colours and something more',
      code: block('@media (forced-colors: active) and (min-width: 40em) { .a { color: CanvasText; } }'),
    },
    { name: 'a word in transition-property names a property', code: block('.a { transition-property: color, tomato; }') },
    { name: 'a word in view-transition-name names a transition', code: block('.a { view-transition-name: salmon; }') },
    {
      name: 'a system colour inside a forced-colours media query is what that mode asks for',
      code: block(
        '@media (forced-colors: active) {\n  .a { border-color: CanvasText; background: Canvas; }\n  @supports (display: grid) { .b { color: buttontext; } }\n}\n@media screen and (forced-colors:active) { .c { outline-color: Highlight; } }',
      ),
    },
    {
      name: 'a word that only has a colour name in it is not a colour',
      code: block('.a { transition: color 1s; color: var(--red); grid-row: reddish; border-style: solid; }'),
    },
    { name: 'a value only the running application knows is not read', code: paragraph(':style="{ color: c }"') },
    { name: 'a file with no styles', code: '<template>\n  <p>Hei</p>\n</template>\n' },
  ].map((test) => ({ ...test, filename })),
  invalid: [
    invalid('a hex colour', block('.a {\n  color: #fff;\n}'), [{ on: '#fff', message: message('#fff', 'color', TEXT_WHITE) }]),
    {
      name: 'a hex colour is where it is in the file',
      code: block('.here {\n  color: #fff;\n}'),
      filename,
      errors: [{ message: message('#fff', 'color', TEXT_WHITE), line: 7, column: 10, endLine: 7, endColumn: 14 }],
    },
    invalid(
      'hex colours of four, six and eight digits',
      block('.a { color: #000f; }\n.b { color: #000000; }\n.c { color: #00000080; }'),
      [
        { on: '#000f', message: message('#000f', 'color', TEXT_BLACK) },
        { on: '#000000', message: message('#000000', 'color', TEXT_BLACK) },
        { on: '#00000080', message: message('#00000080', 'color', TEXT_BLACK) },
      ],
    ),
    invalid(
      'the colour functions that can be compared with the tokens',
      block('.a { color: rgb(0 0 0); }\n.b { color: rgba(0, 0, 0, 0.5); }\n.c { color: hsl(0 0% 0%); }\n.d { color: HSLA(0, 0%, 0%, 1); }'),
      [
        { on: 'rgb(0 0 0)', message: message('rgb(0 0 0)', 'color', TEXT_BLACK) },
        { on: 'rgba(0, 0, 0, 0.5)', message: message('rgba(0, 0, 0, 0.5)', 'color', TEXT_BLACK) },
        { on: 'hsl(0 0% 0%)', message: message('hsl(0 0% 0%)', 'color', TEXT_BLACK) },
        { on: 'HSLA(0, 0%, 0%, 1)', message: message('HSLA(0, 0%, 0%, 1)', 'color', TEXT_BLACK) },
      ],
    ),
    invalid(
      'the colour functions that cannot be compared with the tokens',
      block(
        '.a { color: hwb(0 0% 100%); }\n.b { color: lab(0 0 0); }\n.c { color: lch(0 0 0); }\n.d { color: oklab(0 0 0); }\n.e { color: oklch(0 0 0); }\n.f { color: color(display-p3 0 0 0); }\n.g { color: color-mix(in srgb, var(--vd-color-text-default), white); }',
      ),
      [
        'hwb(0 0% 100%)',
        'lab(0 0 0)',
        'lch(0 0 0)',
        'oklab(0 0 0)',
        'oklch(0 0 0)',
        'color(display-p3 0 0 0)',
        'color-mix(in srgb, var(--vd-color-text-default), white)',
      ].map((colour) => ({ on: colour, message: message(colour, 'color', TEXT_ANY) })),
    ),
    invalid('a named colour, however its letters are cased', block('.a { background: White; }'), [
      { on: 'White', message: message('White', 'background', SURFACE_WHITE) },
    ]),
    invalid('a background property takes a surface token', block('.a { background-color: #fff; }'), [
      { on: '#fff', message: message('#fff', 'background-color', SURFACE_WHITE) },
    ]),
    invalid(
      'a border or outline property takes a border token',
      block('.a { border: 1px solid #ccc; }\n.b { outline-color: #ccc; }\n.c { border-block-end-color: #ccc; }'),
      [
        { on: '#ccc', nth: 0, message: message('#ccc', 'border', BORDER_GREY) },
        { on: '#ccc', nth: 1, message: message('#ccc', 'outline-color', BORDER_GREY) },
        { on: '#ccc', nth: 2, message: message('#ccc', 'border-block-end-color', BORDER_GREY) },
      ],
    ),
    invalid(
      'any other property takes the nearest of all the colour tokens',
      block('.a { box-shadow: 0 0 0 1px #1f5a3b; }\n.b { fill: #1f5a3b; }\n.c { --local: #1f5a3b; }'),
      [
        { on: '#1f5a3b', nth: 0, message: message('#1f5a3b', 'box-shadow', ANY_GREEN) },
        { on: '#1f5a3b', nth: 1, message: message('#1f5a3b', 'fill', ANY_GREEN) },
        { on: '#1f5a3b', nth: 2, message: message('#1f5a3b', '--local', ANY_GREEN) },
      ],
    ),
    invalid(
      'a background takes a surface or a fill token, and no other property but one that takes any colour is given a fill',
      block('.a { background: #2b7049; }\n.b { color: #2b7049; }\n.c { border-color: #2b7049; }\n.d { stroke: #2b7049; }'),
      [
        { on: '#2b7049', nth: 0, message: message('#2b7049', 'background', '`var(--vd-color-fill-neutral)` (#2b7049) or `var(--vd-color-surface-action)` (#1f5a3b).') },
        { on: '#2b7049', nth: 1, message: message('#2b7049', 'color', '`var(--vd-color-text-subtle)` (#676257) or `var(--vd-color-text-default)` (#23211c).') },
        { on: '#2b7049', nth: 2, message: message('#2b7049', 'border-color', '`var(--vd-color-border-action)` (#1f5a3b) or `var(--vd-color-border-strong)` (#858073).') },
        { on: '#2b7049', nth: 3, message: message('#2b7049', 'stroke', '`var(--vd-color-fill-neutral)` (#2b7049) or `var(--vd-color-border-action)` (#1f5a3b).') },
      ],
    ),
    invalid(
      'a colour that is partly transparent is nearest the backdrop, where any colour can be used',
      block('.a { box-shadow: 0 0 0 100vmax rgba(0, 0, 0, 0.5); }'),
      [
        {
          on: 'rgba(0, 0, 0, 0.5)',
          message: message('rgba(0, 0, 0, 0.5)', 'box-shadow', '`var(--vd-color-overlay-backdrop)` (rgba(22, 21, 17, 0.6)) or `var(--vd-color-text-default)` (#23211c).'),
        },
      ],
    ),
    invalid('two colours in one value are two findings, each where it is', block('.a { background: linear-gradient(#fff, white); }'), [
      { on: '#fff', message: message('#fff', 'background', SURFACE_WHITE) },
      { on: 'white', message: message('white', 'background', SURFACE_WHITE) },
    ]),
    invalid('a colour that a custom property falls back to', block('.a { color: var(--local, #fff); }'), [
      { on: '#fff', message: message('#fff', 'color', TEXT_WHITE) },
    ]),
    invalid(
      'a system colour outside a forced-colours media query',
      block('.a { color: CanvasText; }\n@media (min-width: 40em) { .b { color: canvastext; } }\n@media (forced-colors: none) { .c { color: Canvas; } }'),
      [
        { on: 'CanvasText', message: systemMessage('CanvasText', 'color', TEXT_ANY) },
        { on: 'canvastext', message: systemMessage('canvastext', 'color', TEXT_ANY) },
        // The first `Canvas` in the code is the start of `CanvasText`.
        { on: 'Canvas', nth: 1, message: systemMessage('Canvas', 'color', TEXT_ANY) },
      ],
    ),
    invalid(
      'a colour function with a literal colour, a literal channel or a custom property that is not a token in it',
      block(
        '.a { color: rgb(from var(--vd-color-border-default) 255 g b); }\n.b { color: color-mix(in srgb, var(--local), transparent); }\n.c { color: rgb(from #fff r g b); }\n.d { color: color-mix(in srgb, var(--vd-color-text-default, #000), transparent); }\n.e { color: oklch(from var(--vd-color-text-default) calc(l * 0.9) c h); }',
      ),
      [
        'rgb(from var(--vd-color-border-default) 255 g b)',
        'color-mix(in srgb, var(--local), transparent)',
        'rgb(from #fff r g b)',
        'color-mix(in srgb, var(--vd-color-text-default, #000), transparent)',
        'oklch(from var(--vd-color-text-default) calc(l * 0.9) c h)',
      ].map((colour) => ({ on: colour, message: message(colour, 'color', TEXT_ANY) })),
    ),
    invalid(
      'a system colour in a media query that does not require forced colours',
      block('@media not (forced-colors: active) { .a { color: Canvas; } }\n@media print, (forced-colors: active) { .b { color: Field; } }\n@media not all and (forced-colors: active) { .c { color: Mark; } }'),
      [
        { on: 'Canvas', message: systemMessage('Canvas', 'color', TEXT_ANY) },
        { on: 'Field', message: systemMessage('Field', 'color', TEXT_ANY) },
        { on: 'Mark', message: systemMessage('Mark', 'color', TEXT_ANY) },
      ],
    ),
    invalid('in both branches of a condition in an object bound to :style', paragraph(':style="{ color: dark ? \'#fff\' : \'#000\' }"'), [
      { on: '#fff', message: message('#fff', 'color', TEXT_WHITE) },
      { on: '#000', message: message('#000', 'color', TEXT_BLACK) },
    ]),
    invalid('in an array bound to :style', paragraph(':style="[base, on && { color: \'#fff\' }]"'), [
      { on: '#fff', message: message('#fff', 'color', TEXT_WHITE) },
    ]),
    invalid('a hard-coded colour inside a forced-colours media query', block('@media (forced-colors: active) { .a { color: #fff; } }'), [
      { on: '#fff', message: message('#fff', 'color', TEXT_WHITE) },
    ]),
    invalid('in a nested rule of an scss block', block('.a {\n  &:hover { color: #fff; }\n}', ' lang="scss"'), [
      { on: '#fff', message: message('#fff', 'color', TEXT_WHITE) },
    ]),
    invalid('in a static style attribute', paragraph('style="margin: 0; color: #fff"'), [
      { on: '#fff', message: message('#fff', 'color', TEXT_WHITE) },
    ]),
    invalid('in a string bound to :style', paragraph(':style="\'color: #fff\'"'), [
      { on: '#fff', message: message('#fff', 'color', TEXT_WHITE) },
    ]),
    invalid('in an object bound to :style', paragraph(':style="{ color: \'#fff\', backgroundColor: `white` }"'), [
      { on: '#fff', message: message('#fff', 'color', TEXT_WHITE) },
      { on: 'white', message: message('white', 'background-color', SURFACE_WHITE) },
    ]),
    invalid(
      'in a style attribute whose text is not the text of the file, on the attribute value',
      paragraph('style="color: #fff; font-family: &quot;Inter&quot;"'),
      [{ on: '"color: #fff; font-family: &quot;Inter&quot;"', message: message('#fff', 'color', TEXT_WHITE) }],
    ),
  ],
})

tester.run('no-hardcoded-color with no colour tokens', noHardcodedColor([]), {
  valid: [],
  invalid: [
    invalid('there is no token to name', block('.a { color: #fff; }'), [
      { on: '#fff', message: message('#fff', 'color', 'A token of `@varde/tokens`.') },
    ]),
  ],
})

tester.run('no-hardcoded-color with the tokens of the tokens package', noHardcodedColor(loadTokens()), {
  valid: [],
  invalid: [
    invalid('white text is the text on an action', block('.a { color: #fff; }'), [
      {
        on: '#fff',
        message: message('#fff', 'color', '`var(--vd-color-text-on-action)` (#ffffff) or `var(--vd-color-text-on-danger)` (#ffffff).'),
      },
    ]),
  ],
})
