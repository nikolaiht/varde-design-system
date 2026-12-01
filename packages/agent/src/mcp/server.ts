import { realpath, stat } from 'node:fs/promises'
import { resolve } from 'node:path'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'
import type { TokenEntry, TokenType } from '@varde/tokens'
import * as z from 'zod'
import type { Finding } from '../guardrails/check.ts'
import { isInside } from '../inside.ts'
import { versionMismatch } from '../registry/load.ts'
import { noSuchComponent } from '../registry/nearest.ts'
import { RegistryComponentSchema } from '../registry/schema.ts'
import type { Registry } from '../registry/schema.ts'
import { searchTokens } from '../tokens/tokens.ts'

// The MCP server: what a coding agent asks while it builds with Varde. Four tools, each answering
// with structured content and with the same as JSON text. The server writes nothing itself, to
// stdout or to stderr: what it has to say is in its answers.

/** Said in every answer when the registry describes another version of `@varde/vue` than the one installed. */
const warning = z.string().optional()

/** Every type a token can have, as `TokenType` names them. A type that is added there is missing here until it is added. */
const TOKEN_TYPES = {
  color: true,
  dimension: true,
  fontFamily: true,
  fontWeight: true,
  number: true,
  duration: true,
  cubicBezier: true,
  shadow: true,
} satisfies Record<TokenType, true>
const TokenTypeSchema = z.enum(Object.keys(TOKEN_TYPES) as [TokenType, ...TokenType[]])

/** `Finding`, as a schema. */
const FindingSchema = z.object({
  file: z.string(),
  line: z.number(),
  column: z.number(),
  endLine: z.number(),
  endColumn: z.number(),
  rule: z.enum(['no-raw-element', 'no-hardcoded-color', 'no-hardcoded-size', 'no-unknown-token', 'no-style-override', 'check-error']),
  found: z.string(),
  why: z.string(),
  instead: z.string(),
  more: z.string(),
}) satisfies z.ZodType<Finding>

/** An answer: the object as structured content, and the same object as JSON text. */
function answer(structuredContent: Record<string, unknown>): CallToolResult {
  return { content: [{ type: 'text', text: JSON.stringify(structuredContent) }], structuredContent }
}

/** A tool error: why what was asked for cannot be answered, for the agent to read and ask again. */
function refusal(text: string): CallToolResult {
  return { content: [{ type: 'text', text }], isError: true }
}

/**
 * The absolute path of what `check_code` was asked to check, or why it is not checked, in a
 * sentence with the path as it was given: what the file system says of a path names it as it is
 * on this machine, which is not for the agent to read.
 *
 * A path is checked only when it is in the working directory, also after every symbolic link on
 * the way to it is followed. A path that is outside as it is written is refused before it is
 * looked for, so the answer does not tell whether there is such a file. What is checked is a
 * `.vue` file, or a directory. Nothing is read here but where links lead and what kind of thing
 * the path is.
 */
async function pathToCheck(cwd: string, path: string): Promise<{ absolute: string } | { refused: string }> {
  if (path === '') return { refused: '`path` is empty. Give the path of a `.vue` file or of a directory, or give `code`.' }
  // The file system takes no path with a null character in it, and there is no writing one out.
  if (path.includes('\0')) return { refused: 'Cannot check this path: it is not the path of a file.' }
  const cannot = (why: string) => ({ refused: `Cannot check \`${path}\`: ${why}.` })
  const outside = cannot('it is outside the working directory')
  const absolute = resolve(cwd, path)
  if (!isInside(cwd, absolute)) return outside
  try {
    const real = await realpath(absolute)
    if (!isInside(await realpath(cwd), real)) return outside
    if ((await stat(real)).isFile() && !absolute.endsWith('.vue')) return cannot('only .vue files can be checked')
  } catch (error) {
    const { code } = error as NodeJS.ErrnoException
    // A path through something that is not a directory, `app.vue/x`, leads nowhere either.
    return cannot(code === 'ENOENT' || code === 'ENOTDIR' ? 'it does not exist' : `it could not be read (${code ?? 'unknown error'})`)
  }
  return { absolute }
}

/**
 * The MCP server of Varde, not yet connected to a transport.
 *
 * `registry` and `tokens` are what it answers from and what it checks code against. `cwd` is the directory of the application: a
 * path given to `check_code` is relative to it and must be in it, and the version of `@varde/vue`
 * installed for it is the one the registry is compared with. `version` is the version the server
 * says it has, which is the version of this package.
 */
export function createVardeServer(options: { registry: Registry; tokens: TokenEntry[]; cwd: string; version: string }): McpServer {
  const { registry, tokens } = options
  const cwd = resolve(options.cwd)
  const server = new McpServer({ name: 'varde', version: options.version })

  /** The warning as the key of an answer, looked for at every answer: what is installed can change while the server runs. */
  function warned(): { warning?: string } {
    const mismatch = versionMismatch(registry, cwd)
    return mismatch === undefined ? {} : { warning: mismatch }
  }

  server.registerTool(
    'list_components',
    {
      title: 'List components',
      description:
        'List every Varde component with a one-line purpose. Call this first when building a screen, to see what exists before writing any markup.',
      outputSchema: { components: z.array(z.object({ name: z.string(), purpose: z.string() })), warning },
    },
    () => answer({ components: registry.components.map(({ name, purpose }) => ({ name, purpose })), ...warned() }),
  )

  server.registerTool(
    'get_component',
    {
      title: 'Get component',
      description:
        'Get everything about one Varde component: props, v-model bindings, events, slots, when to use it and when not to, what the caller must do for accessibility, and complete examples. Call this before using a component.',
      inputSchema: { name: z.string().describe('The name of a component, as `list_components` gives it, such as `VdButton`.') },
      outputSchema: { ...RegistryComponentSchema.shape, warning },
    },
    ({ name }) => {
      const component = registry.components.find((candidate) => candidate.name === name)
      return component ? answer({ ...component, ...warned() }) : refusal(noSuchComponent(registry.components, name))
    },
  )

  server.registerTool(
    'search_tokens',
    {
      title: 'Search tokens',
      description:
        'Find design tokens by purpose ("subtle text", "card background") or by value ("16px", "#1f6f54"). Returns the CSS custom property to use. Call this before writing any colour, spacing, radius or type value in a style.',
      inputSchema: {
        query: z
          .string()
          .describe('What the token is for ("subtle text", "card background"), or a value to find the nearest tokens to ("16px", "#1f6f54", "700", "120ms").'),
        type: TokenTypeSchema.optional().describe('Only tokens of this type. Left out, tokens of every type.'),
        limit: z.number().int().min(1).optional().describe('How many tokens to return at most. Left out, 8.'),
      },
      outputSchema: {
        matchedBy: z.enum(['value', 'text']),
        tokens: z.array(
          z.object({
            name: z.string(),
            cssVar: z.string(),
            use: z.string(),
            type: TokenTypeSchema,
            description: z.string(),
            value: z.object({ light: z.string(), dark: z.string() }),
            // In a search by value: whether the token has that very value, or is only near it.
            exact: z.boolean().optional(),
          }),
        ),
        warning,
      },
    },
    ({ query, type, limit }) => {
      const found = searchTokens(tokens, query, { ...(type === undefined ? {} : { type }), ...(limit === undefined ? {} : { limit }) })
      return answer({
        matchedBy: found.matchedBy,
        tokens: found.tokens.map(({ name, cssVar, type, description, value, exact }) => ({
          name,
          cssVar,
          use: `var(${cssVar})`,
          type,
          description,
          value,
          ...(exact === undefined ? {} : { exact }),
        })),
        ...warned(),
      })
    },
  )

  server.registerTool(
    'check_code',
    {
      title: 'Check code',
      description:
        'Check a .vue file or a snippet against the Varde guardrails. Returns findings, each with what was found, why it matters, what to use instead and where to read more. Call this before finishing, and again after fixing.',
      // That exactly one of the two is given cannot be said in a flat shape, so it is checked below.
      inputSchema: {
        path: z
          .string()
          .optional()
          .describe('A `.vue` file or a directory to check, relative to the project root. Give exactly one of `path` and `code`.'),
        code: z
          .string()
          .optional()
          .describe('The code to check: a whole `.vue` file or a template fragment. Give exactly one of `path` and `code`.'),
      },
      outputSchema: { findings: z.array(FindingSchema), filesChecked: z.number(), warning },
    },
    async ({ path, code }) => {
      if (path !== undefined && code !== undefined) return refusal('Give `path` or `code`, not both.')
      // What checks a file is loaded when there is one to check: the server starts without it.
      const { check } = await import('../guardrails/check.ts')
      if (code !== undefined) {
        const { findings, filesChecked } = await check({ cwd, code, registry, tokens })
        return answer({ findings, filesChecked, ...warned() })
      }
      if (path === undefined) return refusal('Give `path` or `code`: there is nothing to check.')
      const checked = await pathToCheck(cwd, path)
      if ('refused' in checked) return refusal(checked.refused)
      const { findings, filesChecked } = await check({ cwd, paths: [checked.absolute], registry, tokens })
      return answer({ findings, filesChecked, ...warned() })
    },
  )

  return server
}
