import js from '@eslint/js'
import { defineConfig, globalIgnores } from 'eslint/config'
import pluginVue from 'eslint-plugin-vue'
import tseslint from 'typescript-eslint'

export default defineConfig(
  globalIgnores([
    '**/dist/',
    '**/.nuxt/',
    '**/.output/',
    '.superpowers/',
    // What the eval harness keeps between commands, and the stored rounds: what agents wrote, kept
    // as it was written.
    'evals/.work/',
    'evals/runs/',
    // The screens of the stored runs, built by `pnpm evals render` for the site to show.
    'apps/site/public/runs/',
    // Written by the token build. It is checked by the type checker, not by the linter.
    'packages/tokens/src/generated.ts',
  ]),
  js.configs.recommended,
  tseslint.configs.recommended,
  pluginVue.configs['flat/recommended'],
  {
    name: 'varde/typescript-root',
    // ESLint lints a file with the configuration nearest to it, so the starter of the evals, in
    // `evals/starter`, is linted as the application it is: with its own `eslint.config.js`. With
    // two configurations in one run, typescript-eslint has to be told which directory each is for.
    languageOptions: { parserOptions: { tsconfigRootDir: import.meta.dirname } },
  },
  {
    name: 'varde/commonjs',
    // `.pnpmfile.cjs` is the one CommonJS file: pnpm loads it with `require`.
    files: ['**/*.cjs'],
    languageOptions: { sourceType: 'commonjs', globals: { module: 'writable' } },
  },
  {
    name: 'varde/vue-typescript',
    files: ['**/*.vue'],
    languageOptions: {
      // eslint-plugin-vue parses the file. This is the parser it hands `<script lang="ts">` to.
      parserOptions: { parser: tseslint.parser },
    },
    rules: {
      // TypeScript reports undefined names. typescript-eslint turns this rule off for `.ts` files
      // only, so `<script lang="ts">` needs the same treatment.
      'no-undef': 'off',
      // An optional prop without a default is `undefined`, and its type already says so.
      'vue/require-default-prop': 'off',
    },
  },
  {
    name: 'varde/examples',
    files: [
      'packages/vue/src/components/*/examples/*.vue',
      'packages/agent/test/fixtures/components/*/*/examples/*.vue',
      'packages/vue/gallery/Gallery.vue',
      'packages/vue/test/fixtures/nuxt-app/pages/**/*.vue',
      'apps/site/pages/**/*.vue',
      'evals/test/fixtures/**/pages/**/*.vue',
      'evals/fixtures/**/pages/**/*.vue',
      'evals/tasks/*/reference/pages/**/*.vue',
      'evals/tasks/*/variants/*/pages/**/*.vue',
    ],
    rules: {
      // An example file is named for what it shows (`vertical.vue`), the gallery is the root of
      // its page, and a Nuxt page is named for its route (`index.vue`). Each is rendered as a
      // whole and never used as a tag, so its name cannot be mistaken for an HTML element.
      'vue/multi-word-component-names': 'off',
    },
  },
)
