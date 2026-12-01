# @varde/agent

`@varde/vue` gives an application the components of Varde and their types. This package adds what a coding agent needs to build with them correctly: for every component, when to use it, when not to, and what the caller must do for the result to be accessible; guardrails that check what was built; an MCP server to look things up in and check code with; and the `varde` command, which does the same from a terminal and in CI.

It is a development dependency. Nothing in it ships with the application.

## Installation

Install it beside `@varde/vue` and `@varde/tokens`. Both are peers of this package: it reads the components and the tokens the application has installed, and brings none of its own.

```sh
pnpm add @varde/vue @varde/tokens
pnpm add -D @varde/agent
npx varde init
```

Then restart your coding agent, so that it loads what `init` wrote.

## What `varde init` writes

| File | What it gets |
| --- | --- |
| `AGENTS.md` | A Varde section between the lines `<!-- varde:start -->` and `<!-- varde:end -->`: the rules that always apply, where to look things up, and every component with what it is for. The rest of the file is kept. |
| `.claude/skills/build-varde-screen/SKILL.md` | A skill: the steps for building a screen, from reading the brief to running the check. |
| `.mcp.json` | The server `varde` under `mcpServers`, started with `node node_modules/@varde/agent/dist/cli.js mcp`. Other servers are kept. |
| `package.json` | The script `"varde:check": "varde check"`, when there is a `package.json` and it has no script of that name. |

`init` can be run again, for example after an upgrade: it replaces the Varde section and the skill, and leaves a file alone when it already holds what it should. If `.mcp.json` or `package.json` is not valid JSON, if `AGENTS.md` has one of the two marker lines without the other or has one of them twice, or if one of the files is a link that leads out of the application, it says which file and writes nothing.

Without a `package.json` there is no script to add, and `init` says so: `npx varde check` does the same as the script.

### With a `CLAUDE.md`

Claude Code reads `AGENTS.md` only when there is no `CLAUDE.md`, `.claude/CLAUDE.md` or `CLAUDE.local.md` in the working directory or in a directory above it. Where there is one, the Varde section would go unread, so `init` names the file it found and the line to add to it. Beside `AGENTS.md` that line is:

```markdown
@AGENTS.md
```

An import is read from the directory of the file that has it, so in `.claude/CLAUDE.md` the line is `@../AGENTS.md`. `init` does not edit the file, and says nothing once one of the files has the line. Your own `~/.claude/CLAUDE.md` does not count: Claude Code reads it beside `AGENTS.md`.

## The MCP server

`varde mcp` starts the server on stdin and stdout. It is the coding agent that starts it, from `.mcp.json`. It has four tools:

| Tool | What it answers |
| --- | --- |
| `list_components` | Every component with a one-line purpose. |
| `get_component` | Everything about one component: props, `v-model` bindings, events, slots, when to use it and when not to, what the caller must do for accessibility, and complete examples. |
| `search_tokens` | The design tokens that match a purpose ("subtle text") or are nearest to a value ("16px", "#1f6f54", "700", "120ms"), each with the custom property to use. For a value, each token says whether it is exactly that value. |
| `check_code` | The findings of the guardrails for a `.vue` file or a directory in the application, or for a snippet. |

The same from a terminal:

```sh
npx varde component            # every component
npx varde component VdButton   # one component
npx varde tokens subtle text   # tokens by purpose or by value
npx varde check                # every .vue file under the current directory
npx varde check pages --format json
```

`varde check` ends with 0 when there are no findings, 1 when there are, and 2 when something could not be checked. Under a directory it leaves out `node_modules`, `dist`, `coverage`, `storybook-static` and every directory whose name starts with a full stop, such as `.nuxt` and `.git`.

To start the server from code of your own, import `createVardeServer` from `@varde/agent/mcp`. `check`, `loadRegistry`, `loadTokens` and `searchTokens` are imported from `@varde/agent`, which does not load the MCP SDK.

## The guardrails

Five rules for `.vue` files. Every finding says what was found, why it matters, what to use instead and where to read more.

| Rule | What it finds |
| --- | --- |
| `no-raw-element` | A raw HTML element where Varde has a component, such as `<button>`. Which elements those are is read from the components, so a new component extends the rule. |
| `no-hardcoded-color` | A colour written out in a style: a hex colour, a colour function such as `rgb()`, a named colour, or a system colour outside `@media (forced-colors: active)`. |
| `no-hardcoded-size` | A size written out in a spacing, radius or type property: a length in `margin`, `padding`, `gap`, `border-radius` or `font-size`, a number in `line-height`, a weight in `font-weight`. |
| `no-unknown-token` | `var(--vd-…)` with a name that is neither a token nor a custom property the file declares itself. |
| `no-style-override` | Styles that reach into a Varde component: a selector with a `vd-` class in it, an `@extend` of one, or a declaration that gives a token another value. |

The style rules read `<style>` blocks, `style` attributes and what is written out in a `:style` binding.

### In your own ESLint configuration

`varde check` runs the rules by itself and does not read the application's ESLint configuration. To have the findings in your editor and in your own lint run as well, add the plugin to `eslint.config.js`:

```js
import varde from '@varde/agent/eslint'

export default [
  // …your configuration
  varde.configs.recommended,
]
```

`recommended` turns the five rules on as errors for `**/*.vue`, under the names `varde/no-raw-element` and so on, and parses those files with `vue-eslint-parser`.

## The registry and the installed `@varde/vue`

What the tools and the rules know about the components is the registry: `@varde/agent/registry.json`, with its JSON Schema in `@varde/agent/registry.schema.json`. It is built from the components themselves, their props, events and slots as they are declared, together with the guidance written beside each component, so it describes one version of `@varde/vue`.

Keep the two packages on the same version, and upgrade them together. When the registry describes another version than the one installed in the application, `varde check` and `varde mcp` say so in a warning, and every answer of the MCP server carries it.
