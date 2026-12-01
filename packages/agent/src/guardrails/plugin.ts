import tsParser from '@typescript-eslint/parser'
import type { TokenEntry } from '@varde/tokens'
import type { ESLint } from 'eslint'
import vueParser from 'vue-eslint-parser'
import type { Registry } from '../registry/schema.ts'
import { noHardcodedColor } from './rules/no-hardcoded-color.ts'
import { noHardcodedSize } from './rules/no-hardcoded-size.ts'
import { noRawElement } from './rules/no-raw-element.ts'
import { noStyleOverride } from './rules/no-style-override.ts'
import { noUnknownToken } from './rules/no-unknown-token.ts'

// The guardrails as an ESLint plugin for `.vue` files. The rules are made from a registry and a
// list of tokens, so they say what is true of the components and tokens they are given.

/**
 * The plugin. Its rules are `varde/no-raw-element`, `varde/no-unknown-token`,
 * `varde/no-hardcoded-color`, `varde/no-hardcoded-size` and `varde/no-style-override` when it is
 * registered as `varde`, which is what its `recommended` configuration does: that configuration
 * turns every rule on for `.vue` files and parses them with `vue-eslint-parser`, with
 * `@typescript-eslint/parser` for the script, so `<script setup lang="ts">` is read.
 */
export function createPlugin(options: { registry: Registry; tokens: TokenEntry[] }): ESLint.Plugin {
  const rules = {
    'no-raw-element': noRawElement(options.registry),
    'no-unknown-token': noUnknownToken(options.tokens),
    'no-hardcoded-color': noHardcodedColor(options.tokens),
    'no-hardcoded-size': noHardcodedSize(options.tokens),
    'no-style-override': noStyleOverride(options.tokens),
  }
  const plugin: ESLint.Plugin = { meta: { name: '@varde/agent' }, rules }
  plugin.configs = {
    recommended: {
      name: 'varde/recommended',
      files: ['**/*.vue'],
      plugins: { varde: plugin },
      languageOptions: { parser: vueParser, parserOptions: { parser: tsParser } },
      rules: Object.fromEntries(Object.keys(rules).map((rule) => [`varde/${rule}`, 'error' as const])),
    },
  }
  return plugin
}
