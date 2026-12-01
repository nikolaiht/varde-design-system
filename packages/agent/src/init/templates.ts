import type { Registry } from '../registry/schema.ts'

// The texts `varde init` writes into an application: the section of `AGENTS.md` a coding agent
// reads in every session, the skill it follows when it builds a screen, and how the MCP server is
// started. What the texts name, a component, a prop, a tool, is checked against the registry and
// the server in `test/templates.test.ts`.

/** The lines the section of `AGENTS.md` is between. What is between them is `init`'s to replace. */
export const SECTION_START = '<!-- varde:start -->'
export const SECTION_END = '<!-- varde:end -->'

/**
 * The Varde section of `AGENTS.md`, from the line that starts it to the line that ends it, with
 * every component of the registry and what it is for.
 */
export function agentsMd(registry: Registry): string {
  const components = [...registry.components]
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    .map((component) => `- \`${component.name}\`: ${component.purpose}`)

  return `${SECTION_START}
## Varde design system

This application is built with the Varde design system: the components of \`@varde/vue\` and the tokens of \`@varde/tokens\`.

### Rules

1. Build screens from Varde components. Never use a raw HTML element that a Varde component replaces: \`<button>\`, a text or radio \`<input>\`, a checkbox \`<input>\` with \`role="switch"\`, \`<dialog>\`, \`<meter>\`, \`<h1>\` to \`<h6>\`.
2. In styles, use only the \`--vd-\` custom properties for colour, spacing, radius and type. Never write a hex colour, a named colour or a pixel value for these, and never invent a token name: look it up.
3. Do not style the inside of a Varde component. Its \`vd-\` classes are not an interface.
4. Before using a component, read its metadata. The types say what a prop accepts. The metadata says when to use the component, when not to, and what you must do for the result to be accessible.
5. Before you finish, run the check and fix every finding. Then run it again.

Structural HTML is expected: \`<div>\`, \`<p>\`, \`<ul>\`, \`<table>\`, \`<form>\`, \`<a>\`, landmarks. So are controls Varde has no component for, such as \`<select>\` and \`<textarea>\`. Style them with tokens.

### Looking things up

| To | MCP tool | Without MCP |
| --- | --- | --- |
| See which components exist | \`list_components\` | \`npx varde component\` |
| Read one component's props, guidance and examples | \`get_component\` | \`npx varde component VdButton\` |
| Find a token by purpose or by value | \`search_tokens\` | \`npx varde tokens subtle text\` |
| Check a file or a snippet | \`check_code\` | \`npm run varde:check\` |

### When no component fits

Use semantic HTML styled with tokens, and say in your final message which component was missing and what you built in its place. Do not approximate a missing component by overriding another one.

### Components

${components.join('\n')}
${SECTION_END}`
}

/** The skill `build-varde-screen`, as the file `SKILL.md` of its directory. */
export const SKILL_MD = `---
name: build-varde-screen
description: Build or change a screen with the Varde design system. Use whenever you write or edit a .vue page or component in this application.
---

# Build a screen with Varde

Work through these steps in order. Do not write markup before step 3.

## 1. Read the brief

List what the screen must show, every state it must handle (empty, loading, error, success, a form submitted with nothing filled in) and every action the user can take. A state the brief names is a requirement.

## 2. Look up the components

Call \`list_components\`. For every component you expect to use, call \`get_component\` and read \`avoidWhen\`, \`accessibility\` and \`composition\` before the props. Start from the example closest to what you need.

## 3. Compose the layout

- One \`VdHeading\` with \`level\` 1 for the page, and lower levels in document order. Never skip a level. Use \`size\` to change how a heading looks.
- Space things with \`VdStack\` and its \`gap\`. Do not put margins on children.
- Group related content in \`VdCard\`.
- Use structural HTML for structure: lists, tables, \`<form>\`, \`<main>\`, \`<section>\` with a heading.

## 4. Wire up forms

- A text field and a switch have a \`label\`, a radio group a \`legend\`. Help text goes in \`description\`.
- Put \`novalidate\` on the \`<form>\` and validate on submit yourself.
- Pass the error of a text field or a radio group through its \`error\` prop, with a message that says how to fix it.
- After a failed submit, move focus to the first invalid field with its \`focus()\` method.
- A switch is for a setting that takes effect at once. A choice confirmed with a button is a radio group.

## 5. Handle feedback and confirmation

- A message about the page or about an action is a \`VdAlert\`. A message that appears after an action must be announced: keep the alert rendered and show it with \`open\`, with \`announce\` set.
- An action that costs money or cannot be undone is confirmed in a \`VdDialog\` whose title names the consequence.

## 6. Style with tokens only

Before writing any colour, spacing, radius or type value, call \`search_tokens\` and use the \`var(--vd-…)\` it returns. Never write the raw value, and never guess a token name.

## 7. Check, fix, check again

Call \`check_code\` with the path of every file you wrote, or run \`npm run varde:check\`. Each finding says what to use instead. Fix them all and run the check again until it reports none. Then run the project's type check.

## 8. Report

Say what you built and which states it handles. If Varde lacked a component you needed, name it and say what you used in its place.
`

/**
 * How a coding agent starts the MCP server, as the entry `mcpServers.varde` of `.mcp.json`: Node
 * runs the command of the package that is installed in the application. Nothing in it can
 * download a package, as `npx` would when the package is not installed.
 */
export const MCP_SERVER_ENTRY: { command: 'node'; args: ['node_modules/@varde/agent/dist/cli.js', 'mcp'] } = {
  command: 'node',
  args: ['node_modules/@varde/agent/dist/cli.js', 'mcp'],
}
