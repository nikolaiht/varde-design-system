import { expect, test } from 'vitest'
import { formatMessage, moreAboutComponent, MORE_ABOUT_TOKENS, parseMessage } from '../src/guardrails/message.ts'
import type { MessageParts } from '../src/guardrails/message.ts'

const button: MessageParts = {
  found: 'Raw `<button>` element.',
  why: 'Varde has a component for this, which carries the styling, the states and the accessibility behaviour that a raw element lacks.',
  instead: '`VdButton` from `@varde/vue`.',
  more: 'MCP tool `get_component` with name "VdButton", or `npx varde component VdButton`.',
}

test('a message is what was found, why it matters, what to use instead and where to read more', () => {
  expect(formatMessage(button)).toBe(
    'Raw `<button>` element. Varde has a component for this, which carries the styling, the states and the accessibility behaviour that a raw element lacks. Use instead: `VdButton` from `@varde/vue`. Read more: MCP tool `get_component` with name "VdButton", or `npx varde component VdButton`.',
  )
})

test('a message is read back into the parts it was written from', () => {
  expect(parseMessage(formatMessage(button))).toEqual(button)
})

// What was found often quotes code, and code has full stops of its own.
test('a full stop inside quoted code does not end what was found', () => {
  const parts: MessageParts = {
    found: 'Hardcoded colour `rgb(0 0 0 / 0.5). Not` in `a. b`.',
    why: 'A colour that is not a token does not follow the theme. It stays the same in dark mode.',
    instead: '`var(--vd-color-text-default)`. Or another token.',
    more: MORE_ABOUT_TOKENS,
  }
  expect(parseMessage(formatMessage(parts))).toEqual(parts)
})

test('where to read more names the MCP tool and the command', () => {
  expect(moreAboutComponent('VdButton')).toBe(
    'MCP tool `get_component` with name "VdButton", or `npx varde component VdButton`.',
  )
  expect(MORE_ABOUT_TOKENS).toBe('MCP tool `search_tokens`, or `npx varde tokens <words>`.')
})

test('text that is not a guardrail message is refused', () => {
  expect(() => parseMessage('Parsing error: Unexpected token')).toThrow(/not a guardrail message/)
  expect(() => parseMessage('Found. Why. Use instead: this.')).toThrow(/not a guardrail message/)
})
