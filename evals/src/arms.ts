// The two arms of the eval. Everything that differs between them is here, and nowhere else:
// a workspace, the runner and the preflight all read what an arm has from this list.

export type ArmId = 'baseline' | 'agent-layer'

export interface Arm {
  id: ArmId
  /** The packages of Varde that are installed, from the snapshot. */
  packages: ('tokens' | 'vue' | 'agent')[]
  /** Whether `varde init` is run: `AGENTS.md`, the skill, `.mcp.json` and the `varde:check` script. */
  init: boolean
  /** The scripts the agent may run on top of `typecheck`, `lint` and `build`. */
  extraScripts: string[]
  /** Whether the agent has the tools of the MCP server in `.mcp.json`. */
  mcpTools: boolean
}

export const ARMS: Record<ArmId, Arm> = {
  // A design system as an agent meets it without an agent layer: the components and the tokens,
  // with their types and the README for people.
  baseline: { id: 'baseline', packages: ['tokens', 'vue'], init: false, extraScripts: [], mcpTools: false },
  // The same, with `@varde/agent` installed and set up.
  'agent-layer': { id: 'agent-layer', packages: ['tokens', 'vue', 'agent'], init: true, extraScripts: ['varde:check'], mcpTools: true },
}
