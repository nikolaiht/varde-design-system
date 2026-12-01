// The entry of the package. The guardrails as an ESLint plugin that is ready to use are the entry
// `@varde/agent/eslint`, and the MCP server is the entry `@varde/agent/mcp`, so that what is
// imported from here does not load the SDK the server is built on.
export { check } from './guardrails/check.ts'
export type { CheckResult, Finding } from './guardrails/check.ts'
export { formatJson, formatText } from './guardrails/format.ts'
export { formatMessage, parseMessage } from './guardrails/message.ts'
export type { MessageParts } from './guardrails/message.ts'
export { createPlugin } from './guardrails/plugin.ts'
export { init, InitError } from './init/init.ts'
export type { InitResult } from './init/init.ts'
export { agentsMd, MCP_SERVER_ENTRY, SKILL_MD } from './init/templates.ts'
export { loadTokens, searchTokens } from './tokens/tokens.ts'
export type { FoundToken } from './tokens/tokens.ts'
export { loadRegistry, versionMismatch } from './registry/load.ts'
export { REGISTRY_SCHEMA_ID, RegistrySchema } from './registry/schema.ts'
export type { Registry, RegistryComponent, RegistryProp } from './registry/schema.ts'
