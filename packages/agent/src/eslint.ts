import type { ESLint } from 'eslint'
import { createPlugin } from './guardrails/plugin.ts'
import { loadRegistry } from './registry/load.ts'
import { loadTokens } from './tokens/tokens.ts'

// The guardrails as an ESLint plugin that is ready to use, for an application that wants them in
// its own linting: `import varde from '@varde/agent/eslint'`, and `varde.configs.recommended` in
// its `eslint.config.js`. The rules are made from the registry and the tokens of this package.

const plugin: ESLint.Plugin = createPlugin({ registry: loadRegistry(), tokens: loadTokens() })

export default plugin
