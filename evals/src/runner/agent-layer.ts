import type { Arm } from '../arms.ts'

// What the agent layer adds to a session, by the names a session reports it under, and whether a
// session has what its arm is to have. The permissions, the preflight and every run read the
// names from here, so that what is allowed, what is checked before a round and what is checked
// in each run are the same things.

/** The skill `varde init` writes. */
export const SKILL = 'build-varde-screen'

/** The MCP server `varde init` adds to `.mcp.json`. */
export const MCP_SERVER = 'varde'

/** The tools of the MCP server of `@varde/agent`, as the SDK names them: `mcp__<server>__<tool>`. */
export const MCP_TOOLS: string[] = ['list_components', 'get_component', 'search_tokens', 'check_code'].map((tool) => `mcp__${MCP_SERVER}__${tool}`)

/** What a session says of itself in its first message, as far as an arm is told from it. */
export interface Reported {
  skills: readonly string[]
  mcpServers: readonly { name: string; status: string }[]
  tools: readonly string[]
}

/**
 * What is wrong with what a session reported, held against its arm, one sentence for each thing.
 * The arm with the agent layer has the skill, the MCP server connected, and its four tools. The
 * baseline has no skill of that name, no MCP server and no tool of one.
 */
export function armProblems(arm: Arm, reported: Reported): string[] {
  const problems: string[] = []
  const say = (problem: string): void => void problems.push(`The ${arm.id} arm ${problem}`)
  const hasSkill = reported.skills.includes(SKILL)
  const connected = reported.mcpServers.some((server) => server.name === MCP_SERVER && server.status === 'connected')
  const servers = reported.mcpServers.map(({ name, status }) => `${name} (${status})`).join(', ') || 'none'
  const mcpTools = reported.tools.filter((tool) => tool.startsWith('mcp__'))

  if (arm.init && !hasSkill) say(`lacks the skill \`${SKILL}\`. Its skills are: ${reported.skills.join(', ') || 'none'}.`)
  if (!arm.init && hasSkill) say(`has the skill \`${SKILL}\`, which only an arm with the agent layer is to have.`)

  if (arm.mcpTools) {
    if (!connected) say(`has no MCP server \`${MCP_SERVER}\` that is connected. Its servers are: ${servers}.`)
    const missing = MCP_TOOLS.filter((tool) => !reported.tools.includes(tool))
    if (missing.length > 0) say(`lacks ${missing.length === 1 ? 'a tool' : 'tools'} of the MCP server: ${missing.map((tool) => `\`${tool}\``).join(', ')}.`)
  } else {
    if (reported.mcpServers.length > 0) say(`has an MCP server, and is to have none: ${reported.mcpServers.map(({ name }) => name).join(', ')}.`)
    if (mcpTools.length > 0) say(`has ${mcpTools.length === 1 ? 'a tool' : 'tools'} of an MCP server, and is to have none: ${mcpTools.map((tool) => `\`${tool}\``).join(', ')}.`)
  }
  return problems
}
