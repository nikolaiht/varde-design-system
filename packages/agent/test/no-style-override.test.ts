import tsParser from '@typescript-eslint/parser'
import { RuleTester } from 'eslint'
import { describe, it } from 'vitest'
import vueParser from 'vue-eslint-parser'
import { noStyleOverride } from '../src/guardrails/rules/no-style-override.ts'
import { loadTokens } from '../src/tokens/tokens.ts'
import { at, block, paragraph, tokens } from './guardrail-fixtures.ts'

RuleTester.describe = describe
RuleTester.it = it
RuleTester.itOnly = it.only

const REST =
  " A component's internal classes are not part of its interface and change without notice, and overriding them breaks states the component has been tested in. Use instead: The component's props. If no prop gives what the design asks for, say so in your final message. Do not work around it. Read more: MCP tool `list_components`, or `npx varde component <Name>`."

/** The whole message for a selector that reaches into a component. */
function selectorMessage(selector: string): string {
  return `Selector \`${selector}\` styles the inside of a Varde component.${REST}`
}

/** The whole message for an `@extend` that takes the styles of a class of a component. */
function extendMessage(rule: string): string {
  return `Rule \`${rule}\` takes its styles from the inside of a Varde component.${REST}`
}

/** The whole message for a declaration that sets a token. */
function tokenMessage(token: string): string {
  return `Declaration sets the token \`${token}\`. Redefining a token changes every component that uses it, in ways none of them has been tested in. Use instead: Leave the token as it is. For a value of your own, declare a custom property with another name, for example \`--page-gutter\`, and build it from tokens. Read more: MCP tool \`search_tokens\`, or \`npx varde tokens <words>\`.`
}

const tester = new RuleTester({
  files: ['**/*.vue'],
  languageOptions: { parser: vueParser, parserOptions: { parser: tsParser } },
})

const filename = 'Example.vue'

/** An invalid case whose problems are each on a stretch of the code, in the order they are reported. */
function invalid(name: string, code: string, errors: { on: string; nth?: number; message: string }[]) {
  return { name, code, filename, errors: errors.map(({ on, nth, message }) => ({ message, ...at(code, on, nth) })) }
}

/** An invalid case of one selector, which is what the problem is on and what its message quotes. */
function selector(name: string, written: string, attributes?: string) {
  return invalid(name, block(`${written} { display: none; }`, attributes), [{ on: written, message: selectorMessage(written) }])
}

tester.run('no-style-override', noStyleOverride(tokens), {
  valid: [
    { name: "the application's own classes", code: block('.card > .title:hover, p.lead::first-line { color: var(--vd-color-text-default); }') },
    {
      name: 'a class that only has vd- inside its name, or begins with vd without the hyphen',
      code: block('.my-vd-card { display: grid; }\n.vdx, .vd, .vd_card { display: grid; }'),
    },
    {
      name: "a custom property with Varde's prefix that is not a token is another rule's to judge",
      code: block('.a { --vd-local: 4px; --vd-space-medium: 1rem; }'),
    },
    { name: 'a custom property of the application', code: block('.a { --gap: var(--vd-space-m); --space-m: 1rem; }') },
    { name: 'reading a token is not setting it', code: block('.a { gap: var(--vd-space-m); }') },
    {
      name: 'an attribute selector that is not on class, or on a class that is not of Varde',
      code: block('[data-kind="vd-card"] { display: grid; }\n[class~="card"] { display: grid; }\n[classes*="vd-"] { display: grid; }'),
    },
    { name: 'a class of Varde inside a string of a selector', code: block('a[href="page.vd-button"] { display: grid; }') },
    { name: 'a class of Varde inside a comment', code: block('.a /* .vd-button */ .b { display: grid; }') },
    { name: 'a value only the running application knows is not read', code: paragraph(':style="{ [name]: \'4px\' }"') },
    { name: "an @extend of the application's own class or placeholder", code: block('.page { @extend .card; @extend %vd-like; }', ' lang="scss"') },
    { name: 'an at-rule that is not @extend is not read as a selector', code: block('@import ".vd-button.css";\n@media (min-width: 40em) { .a { color: inherit; } }') },
    { name: 'a file with no styles', code: '<template>\n  <VdButton class="vd-button">Hei</VdButton>\n</template>\n' },
  ].map((test) => ({ ...test, filename })),
  invalid: [
    selector('an internal class of a component', '.vd-button__label'),
    {
      name: 'a selector is where it is in the file',
      code: block('.vd-meter__bar { display: none; }'),
      filename,
      errors: [{ message: selectorMessage('.vd-meter__bar'), line: 6, column: 1, endLine: 6, endColumn: 15 }],
    },
    selector('the root class of a component', '.vd-card'),
    selector('a class of Varde among other selectors', '.page > .vd-card.is-wide:hover'),
    selector('inside :deep()', '.page :deep(.vd-button__label)'),
    selector('inside :global()', ':global(.vd-dialog)'),
    selector('inside :is()', '.page :is(h2, .vd-card__title)'),
    selector('inside :where()', ':where(.vd-field) input'),
    selector('inside :not()', 'button:not(.vd-button)'),
    selector('an attribute selector on class, with a quoted value', '[class*="vd-"]'),
    selector('an attribute selector on class, with a value that is not quoted', 'div[class^=vd-button]'),
    selector("an attribute selector on class, with a value that has a class of Varde in it", "[ class ~= 'card vd-card' i ]"),
    invalid('a list of selectors is one finding, on the whole list', block('.a,\n.b .vd-card { display: none; }'), [
      { on: '.a,\n.b .vd-card', message: selectorMessage('.a, .b .vd-card') },
    ]),
    invalid('each rule that reaches into a component is a finding', block('.vd-card { display: none; }\n.a { color: inherit; }\n.vd-meter { display: none; }'), [
      { on: '.vd-card', message: selectorMessage('.vd-card') },
      { on: '.vd-meter', message: selectorMessage('.vd-meter') },
    ]),
    invalid('in a nested rule of an scss block', block('.page {\n  .vd-card { display: none; }\n}', ' lang="scss"'), [
      { on: '.vd-card', message: selectorMessage('.vd-card') },
    ]),
    invalid('inside a media query', block('@media (min-width: 40em) { .vd-card { display: none; } }'), [
      { on: '.vd-card', message: selectorMessage('.vd-card') },
    ]),
    invalid('a declaration that sets a token', block('.page {\n  --vd-space-m: 4px;\n}'), [
      { on: '--vd-space-m: 4px', message: tokenMessage('--vd-space-m') },
    ]),
    invalid('a declaration that sets a token on the root', block(':root { --vd-color-text-default: #000 }', ''), [
      { on: '--vd-color-text-default: #000', message: tokenMessage('--vd-color-text-default') },
    ]),
    invalid('a token set in a static style attribute', paragraph('style="--vd-space-m: 4px"'), [
      { on: '--vd-space-m: 4px', message: tokenMessage('--vd-space-m') },
    ]),
    invalid('a token set in an object bound to :style', paragraph(':style="{ \'--vd-space-m\': \'4px\' }"'), [
      { on: "'--vd-space-m': '4px'", message: tokenMessage('--vd-space-m') },
    ]),
    invalid('a token set to a value only the running application knows', paragraph(':style="{ \'--vd-space-m\': gutter }"'), [
      { on: "'--vd-space-m': gutter", message: tokenMessage('--vd-space-m') },
    ]),
    invalid('a token set to one of two values is one finding', paragraph(':style="[{ \'--vd-space-m\': tight ? \'4px\' : \'8px\' }]"'), [
      { on: "'--vd-space-m': tight ? '4px' : '8px'", message: tokenMessage('--vd-space-m') },
    ]),
    invalid('an @extend of a class of a component, in scss', block('.page {\n  @extend .vd-card;\n  @extend .card, .vd-button--primary !optional;\n}', ' lang="scss"'), [
      { on: '@extend .vd-card', message: extendMessage('@extend .vd-card') },
      { on: '@extend .card, .vd-button--primary !optional', message: extendMessage('@extend .card, .vd-button--primary !optional') },
    ]),
  ],
})

tester.run('no-style-override with the tokens of the tokens package', noStyleOverride(loadTokens()), {
  valid: [],
  invalid: [
    invalid('every token of the package is one that must not be set', block('.a { --vd-size-target-min: 1rem; }'), [
      { on: '--vd-size-target-min: 1rem', message: tokenMessage('--vd-size-target-min') },
    ]),
  ],
})
