import { expect, onTestFinished, test } from 'vitest'
import { userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import { tokenColour } from '../../test/tokens'
import sharedCss from './shared.css?inline'

test('visually hidden text names its control and takes up no room', async () => {
  const screen = await render({
    template: '<button type="button"><span class="vd-visually-hidden">Lukk dialogen</span></button>',
  })
  await expect.element(screen.getByRole('button', { name: 'Lukk dialogen' })).toBeInTheDocument()
  const hidden = screen.getByText('Lukk dialogen').element()
  const box = hidden.getBoundingClientRect()
  expect(box.width).toBeLessThanOrEqual(1)
  expect(box.height).toBeLessThanOrEqual(1)
  expect(getComputedStyle(hidden).position).toBe('absolute')
})

test('a focusable element draws the token ring outside itself on keyboard focus', async () => {
  // A shadow root takes the tokens from the page but none of its rules, so the base stylesheet's
  // own focus ring is absent and what is measured is the shared stylesheet alone.
  const host = document.createElement('div')
  document.body.append(host)
  onTestFinished(() => host.remove())
  const shadow = host.attachShadow({ mode: 'open' })
  shadow.innerHTML = `<style>${sharedCss}</style><button type="button" class="vd-focusable">Lagre</button>`
  const button = shadow.querySelector('button')!

  expect(getComputedStyle(button).outlineStyle).toBe('none')
  await userEvent.tab()

  expect(shadow.activeElement).toBe(button)
  const style = getComputedStyle(button)
  expect(style.outlineStyle).toBe('solid')
  expect(style.outlineWidth).toBe('3px')
  expect(style.outlineColor).toBe(tokenColour('color-border-focus'))
  // A positive offset puts the ring on the surface around the element, never on its own fill.
  expect(style.outlineOffset).toBe('2px')
})
