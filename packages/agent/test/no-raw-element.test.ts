import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import tsParser from '@typescript-eslint/parser'
import { Linter, RuleTester } from 'eslint'
import { describe, expect, it, test } from 'vitest'
import vueParser from 'vue-eslint-parser'
import { createPlugin } from '../src/guardrails/plugin.ts'
import { noRawElement } from '../src/guardrails/rules/no-raw-element.ts'
import { buildRegistry } from '../src/registry/build.ts'
import type { Registry, RegistryComponent } from '../src/registry/schema.ts'

RuleTester.describe = describe
RuleTester.it = it
RuleTester.itOnly = it.only

type Replaces = RegistryComponent['replaces']

function component(name: string, replaces: Replaces): RegistryComponent {
  return {
    name,
    import: `import { ${name} } from '@varde/vue'`,
    purpose: `What ${name} is for.`,
    useWhen: ['When it fits.'],
    avoidWhen: [],
    accessibility: ['It is accessible.'],
    composition: [],
    replaces,
    props: [],
    models: [],
    events: [],
    slots: [],
    exposed: [],
    examples: [],
  }
}

function registryOf(components: RegistryComponent[]): Registry {
  return { $schema: './registry.schema.json', package: { name: '@varde/vue', version: '0.0.0' }, components }
}

// The `replaces` of the real components, written out, so a test says what it is tested against.
const components = [
  component('VdAlert', []),
  component('VdButton', [{ element: 'button' }]),
  component('VdDialog', [{ element: 'dialog' }]),
  component(
    'VdHeading',
    ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].map((element) => ({ element })),
  ),
  // A meter is not a progress indicator, so no component replaces `<progress>`.
  component('VdMeter', [{ element: 'meter' }]),
  component('VdRadioGroup', [{ element: 'input', where: [{ attribute: 'type', values: ['radio'] }] }]),
  component('VdSwitch', [
    {
      element: 'input',
      where: [
        { attribute: 'type', values: ['checkbox'] },
        { attribute: 'role', values: ['switch'] },
      ],
    },
  ]),
  component('VdTextField', [
    {
      element: 'input',
      where: [{ attribute: 'type', values: ['text', 'email', 'tel', 'password', 'search', 'url'], orMissing: true }],
    },
  ]),
]

const registry = registryOf(components)

const WHY =
  'Varde has a component for this, which carries the styling, the states and the accessibility behaviour that a raw element lacks.'

/** The whole message for an element as it is described, and the component that replaces it. */
function message(element: string, name: string): string {
  return `Raw \`${element}\` element. ${WHY} Use instead: \`${name}\` from \`@varde/vue\`. Read more: MCP tool \`get_component\` with name "${name}", or \`npx varde component ${name}\`.`
}

/** A component whose template is one line, the second of the file, indented by two spaces. */
function template(line: string): string {
  return `<template>\n  ${line}\n</template>\n`
}

const tester = new RuleTester({
  files: ['**/*.vue'],
  languageOptions: { parser: vueParser, parserOptions: { parser: tsParser } },
})

const filename = 'Example.vue'

tester.run('no-raw-element', noRawElement(registry), {
  valid: [
    '<div>Hei</div>',
    '<p>Hei</p>',
    '<a href="/abonnement">Abonnement</a>',
    '<form><p>Hei</p></form>',
    '<ul><li>Hei</li></ul>',
    '<table><tbody><tr><td>Hei</td></tr></tbody></table>',
    '<select><option>Hei</option></select>',
    '<textarea />',
    '<progress />',
    '<input type="checkbox">',
    '<input type="file">',
    '<input type="hidden">',
    '<input :type="t">',
    '<input v-bind="attributes">',
    '<input :[name]="value">',
    '<input type="checkbox" :role="role">',
    '<component :is="\'button\'" />',
    '<VdButton>Lagre</VdButton>',
    '<vd-button>Lagre</vd-button>',
    '<Button>Lagre</Button>',
    '<Dialog />',
    '<svg><a href="/abonnement"><title>Abonnement</title></a></svg>',
  ].map((line) => ({ code: template(line), filename })),
  invalid: [
    ['<button>Lagre</button>', '<button>', 'VdButton', 11],
    ['<button type="submit" class="primary">Lagre</button>', '<button>', 'VdButton', 41],
    ['<input>', '<input>', 'VdTextField', 10],
    ['<input v-model="name" />', '<input>', 'VdTextField', 27],
    ['<input type="email">', '<input type="email">', 'VdTextField', 23],
    ['<input type="EMAIL">', '<input type="EMAIL">', 'VdTextField', 23],
    ['<input type="radio">', '<input type="radio">', 'VdRadioGroup', 23],
    ['<input type="checkbox" role="switch">', '<input type="checkbox" role="switch">', 'VdSwitch', 40],
    ['<input role="switch" type="checkbox">', '<input type="checkbox" role="switch">', 'VdSwitch', 40],
    ['<dialog>Hei</dialog>', '<dialog>', 'VdDialog', 11],
    ['<meter value="0.4" />', '<meter>', 'VdMeter', 24],
    ['<h1>Hei</h1>', '<h1>', 'VdHeading', 7],
    ['<h4>Hei</h4>', '<h4>', 'VdHeading', 7],
    ['<input :type="\'text\'">', '<input type="text">', 'VdTextField', 25],
    ['<input v-bind:type="`tel`">', '<input type="tel">', 'VdTextField', 30],
  ].map(([line, element, name, endColumn]) => ({
    code: template(line as string),
    filename,
    errors: [{ message: message(element as string, name as string), line: 2, column: 3, endLine: 2, endColumn: endColumn as number }],
  })),
})

tester.run('no-raw-element in a component with a typed script', noRawElement(registry), {
  valid: [
    {
      code: '<script setup lang="ts">\nconst kind: string = \'text\'\n</script>\n\n<template>\n  <input :type="kind">\n</template>\n',
      filename,
    },
  ],
  invalid: [
    {
      code: '<script setup lang="ts">\nconst name: string = \'Kari\'\n</script>\n\n<template>\n  <section>\n    <h2>{{ name }}</h2>\n    <button\n      type="button"\n    >\n      Lagre\n    </button>\n  </section>\n</template>\n',
      filename,
      errors: [
        { message: message('<h2>', 'VdHeading'), line: 7, column: 5, endLine: 7, endColumn: 9 },
        { message: message('<button>', 'VdButton'), line: 8, column: 5, endLine: 10, endColumn: 6 },
      ],
    },
  ],
})

// The rule has no list of elements of its own. What it flags is what the registry says is replaced.
tester.run(
  'no-raw-element with one more component in the registry',
  noRawElement(registryOf([...components, component('VdSelect', [{ element: 'select' }])])),
  {
    valid: [{ code: template('<textarea />'), filename }],
    invalid: [
      {
        code: template('<select><option>Hei</option></select>'),
        filename,
        errors: [{ message: message('<select>', 'VdSelect'), line: 2, column: 3, endLine: 2, endColumn: 11 }],
      },
    ],
  },
)

tester.run('no-raw-element with nothing in the registry', noRawElement(registryOf([])), {
  valid: [{ code: template('<button>Lagre</button>'), filename }],
  invalid: [],
})

test('the plugin has the rule, and its recommended configuration reads a component with a typed script', () => {
  const plugin = createPlugin({ registry, tokens: [] })
  expect(Object.keys(plugin.rules ?? {}).sort()).toEqual([
    'no-hardcoded-color',
    'no-hardcoded-size',
    'no-raw-element',
    'no-style-override',
    'no-unknown-token',
  ])
  const code = '<script setup lang="ts">\nconst label: string = \'Lagre\'\n</script>\n\n<template>\n  <button>{{ label }}</button>\n</template>\n'
  const messages = new Linter().verify(code, plugin.configs?.recommended as Linter.Config, 'Example.vue')
  expect(messages).toMatchObject([
    { ruleId: 'varde/no-raw-element', severity: 2, message: message('<button>', 'VdButton'), line: 6, column: 3 },
  ])
})

test('the registry of the real components flags a raw button and a raw meter, and not a raw progress', async () => {
  const vuePackage = fileURLToPath(new URL('../../vue', import.meta.url))
  const real = await buildRegistry({
    componentsDir: join(vuePackage, 'src/components'),
    tsconfig: join(vuePackage, 'tsconfig.json'),
    version: '0.0.0',
  })
  const plugin = createPlugin({ registry: real, tokens: [] })
  const lint = (line: string) => new Linter().verify(template(line), plugin.configs?.recommended as Linter.Config, 'Example.vue')
  expect(lint('<button>Lagre</button>')).toMatchObject([
    { ruleId: 'varde/no-raw-element', message: message('<button>', 'VdButton'), line: 2, column: 3 },
  ])
  expect(lint('<meter value="0.4" />')).toMatchObject([
    { ruleId: 'varde/no-raw-element', message: message('<meter>', 'VdMeter'), line: 2, column: 3 },
  ])
  // A meter is not a progress indicator, so nothing replaces `<progress>`.
  expect(lint('<progress value="0.4" />')).toEqual([])
})
