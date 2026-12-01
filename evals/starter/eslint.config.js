import { defineConfig, globalIgnores } from 'eslint/config'
import pluginVue from 'eslint-plugin-vue'
import tseslint from 'typescript-eslint'

export default defineConfig(
  globalIgnores(['.nuxt/', '.output/']),
  tseslint.configs.recommended,
  pluginVue.configs['flat/recommended'],
  {
    // The directory this configuration is for, said outright.
    languageOptions: { parserOptions: { tsconfigRootDir: import.meta.dirname } },
  },
  {
    files: ['**/*.vue'],
    // eslint-plugin-vue parses the file. This is the parser it hands `<script lang="ts">` to.
    languageOptions: { parserOptions: { parser: tseslint.parser } },
  },
  {
    files: ['pages/**/*.vue'],
    // A page is named for its route, and is never used as a tag.
    rules: { 'vue/multi-word-component-names': 'off' },
  },
)
