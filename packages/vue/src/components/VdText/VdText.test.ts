import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { testExamplesHaveNoAxeViolations } from '../../../test/examples'
import { tokenColour } from '../../../test/tokens'
import VdText from './VdText.vue'

test('renders the element and tone asked for', async () => {
  const screen = await render(VdText, { props: { as: 'span', tone: 'subtle', size: 's' }, slots: { default: 'Forfaller 14. desember' } })
  const el = screen.getByText('Forfaller 14. desember').element()
  expect(el.tagName).toBe('SPAN')
  expect(getComputedStyle(el).fontSize).toBe('14px')
})

test('on its own in the page it is a paragraph with the page text styles and no margin', async () => {
  const screen = await render(VdText, { slots: { default: 'Neste faktura kommer 1. januar' } })
  const el = screen.getByText('Neste faktura kommer 1. januar').element()
  const style = getComputedStyle(el)
  expect(el.tagName).toBe('P')
  expect(el.className).toBe('vd-text')
  expect(style.fontSize).toBe('16px')
  expect(style.fontWeight).toBe('400')
  expect(style.lineHeight).toBe('24px')
  expect(style.color).toBe(tokenColour('color-text-default'))
  expect(style.marginBlockStart).toBe('0px')
  expect(style.marginBlockEnd).toBe('0px')
})

test.each(['p', 'span', 'div', 'strong', 'small'] as const)('renders as %s', async (as) => {
  const screen = await render(VdText, { props: { as }, slots: { default: 'Familierabatt' } })
  expect(screen.getByText('Familierabatt').element().tagName).toBe(as.toUpperCase())
})

test.each([
  ['s', '14px'],
  ['m', '16px'],
  ['l', '18px'],
] as const)('size %s is %s', async (size, fontSize) => {
  const screen = await render(VdText, { props: { size }, slots: { default: 'Familierabatt' } })
  expect(getComputedStyle(screen.getByText('Familierabatt').element()).fontSize).toBe(fontSize)
})

test.each([
  ['default', 'color-text-default'],
  ['subtle', 'color-text-subtle'],
  ['danger', 'color-text-danger'],
  ['success', 'color-text-success'],
] as const)('tone %s uses %s', async (tone, token) => {
  const screen = await render(VdText, { props: { tone }, slots: { default: 'Familierabatt' } })
  expect(getComputedStyle(screen.getByText('Familierabatt').element()).color).toBe(tokenColour(token))
})

test.each([
  ['regular', '400'],
  ['medium', '500'],
  ['bold', '700'],
] as const)('weight %s is %s', async (weight, fontWeight) => {
  const screen = await render(VdText, { props: { weight }, slots: { default: 'Familierabatt' } })
  expect(getComputedStyle(screen.getByText('Familierabatt').element()).fontWeight).toBe(fontWeight)
})

test('a prop that is passed wins over what the element looks like on its own', async () => {
  const screen = await render(VdText, { props: { as: 'small', size: 'l', weight: 'bold' }, slots: { default: 'Familierabatt' } })
  const style = getComputedStyle(screen.getByText('Familierabatt').element())
  expect(style.fontSize).toBe('18px')
  expect(style.fontWeight).toBe('700')
})

test('what is not passed is inherited: text inside text keeps the outer colour and size', async () => {
  const screen = await render({
    components: { VdText },
    template: '<VdText tone="danger" size="l">Fakturaen forfalt <VdText as="span" weight="bold">14. desember</VdText></VdText>',
  })
  const style = getComputedStyle(screen.getByText('14. desember').element())
  expect(style.color).toBe(tokenColour('color-text-danger'))
  expect(style.fontSize).toBe('18px')
  expect(style.fontWeight).toBe('700')
})

test('as strong it is bold', async () => {
  const screen = await render(VdText, { props: { as: 'strong' }, slots: { default: 'Familierabatt' } })
  expect(getComputedStyle(screen.getByText('Familierabatt').element()).fontWeight).toBe('700')
})

test('as small it is smaller than what it sits in', async () => {
  const screen = await render({
    components: { VdText },
    template: '<VdText size="m">Pris per måned <VdText as="small">inkludert mva.</VdText></VdText>',
  })
  const fontSize = Number.parseFloat(getComputedStyle(screen.getByText('inkludert mva.').element()).fontSize)
  expect(fontSize).toBeLessThan(16)
})

test('breaks a word that is wider than the space it has', async () => {
  const screen = await render({
    components: { VdText },
    template: '<div style="inline-size: 100px"><VdText>abonnementsendringsbekreftelse</VdText></div>',
  })
  const el = screen.getByText('abonnementsendringsbekreftelse').element()
  expect(el.scrollWidth).toBeLessThanOrEqual(el.clientWidth)
})

test('a word that does not fit is hyphenated by the language of the page, and broken anywhere only as the last resort', async () => {
  expect(document.documentElement.lang).toBe('nb')
  const screen = await render(VdText, { slots: { default: 'Vi har sendt en abonnementsendringsbekreftelse.' } })
  const style = getComputedStyle(screen.container.firstElementChild!)
  expect(style.hyphens).toBe('auto')
  expect(style.overflowWrap).toBe('break-word')
})

test.each([
  ['default', 'color-text-default'],
  ['subtle', 'color-text-subtle'],
  ['danger', 'color-text-danger'],
  ['success', 'color-text-success'],
  ['warning', 'color-text-warning'],
] as const)('tone %s is %s', async (tone, token) => {
  const screen = await render(VdText, { props: { tone }, slots: { default: 'Fakturaen forfaller i morgen' } })
  expect(getComputedStyle(screen.getByText('Fakturaen forfaller i morgen').element()).color).toBe(tokenColour(token))
})

testExamplesHaveNoAxeViolations(import.meta.glob('./examples/*.vue', { eager: true, import: 'default' }))
