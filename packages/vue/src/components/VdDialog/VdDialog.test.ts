import { createSSRApp, defineComponent, h, nextTick, ref } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { expect, onTestFinished, test, vi } from 'vitest'
import { cdp, page, userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import { expectNoAxeViolations } from '../../../test/a11y'
import { tokenColour } from '../../../test/tokens'
import VdDialog from './VdDialog.vue'

/** A page with a trigger, the model's value in text, and a dialog with two actions. */
const Host = {
  components: { VdDialog },
  props: { body: { type: String, default: 'Du bytter til Varde 15 GB fra neste måned.' } },
  emits: ['close'],
  setup() {
    return { open: ref(false) }
  },
  template: `
    <button type="button" @click="open = true">Bytt</button>
    <span data-testid="open-state">{{ open }}</span>
    <VdDialog v-model:open="open" title="Bytte abonnement?" @close="$emit('close')">
      <p>{{ body }}</p>
      <template #actions>
        <button type="button" autofocus @click="open = false">Avbryt</button>
        <button type="button" @click="open = false">Bekreft</button>
      </template>
    </VdDialog>
  `,
}

/** Two dialogs, each with its own model, and a switch that removes the second from the page. */
const TwoDialogs = {
  components: { VdDialog },
  setup() {
    return { first: ref(false), second: ref(false), hasSecond: ref(true) }
  },
  template: `
    <button type="button" @click="first = true">Første</button>
    <VdDialog v-model:open="first" title="Første dialog">
      <button type="button" @click="second = true">Andre</button>
      <button type="button" @click="first = false">Lukk første</button>
      <button type="button" @click="hasSecond = false">Fjern andre</button>
    </VdDialog>
    <VdDialog v-if="hasSecond" v-model:open="second" title="Andre dialog">Tekst</VdDialog>
  `,
}

/**
 * Renders `template`, which holds dialogs bound to `open`, and opens them once it is in the page.
 * `render` moves what it has mounted out of a wrapper element, and a modal dialog that is moved
 * leaves the top layer, so a dialog that is to be modal in a test is opened after the render.
 */
async function renderThenOpen(template: string): Promise<Awaited<ReturnType<typeof render>>> {
  const open = ref(false)
  const screen = await render({ components: { VdDialog }, setup: () => ({ open }), template })
  open.value = true
  await nextTick()
  return screen
}

/**
 * A click sent from script, for where the click is not what the test is about. It also reaches a
 * button in a dialog that is behind another one, which a pointer cannot.
 */
function press(button: { element: () => Element }): void {
  ;(button.element() as HTMLElement).click()
}

const isLocked = (): boolean => document.documentElement.classList.contains('vd-dialog-open')

test('opens as a modal dialog named by its title', async () => {
  const screen = await render(Host)
  await screen.getByRole('button', { name: 'Bytt' }).click()
  const dialog = screen.getByRole('dialog', { name: 'Bytte abonnement?' })
  await expect.element(dialog).toBeVisible()
  expect((dialog.element() as HTMLDialogElement).matches(':modal')).toBe(true)
})

test('the title is an h2 the dialog is labelled by, and the close button comes after it', async () => {
  const screen = await render(Host)
  await screen.getByRole('button', { name: 'Bytt' }).click()
  const dialog = screen.getByRole('dialog').element()
  const title = screen.getByRole('heading', { level: 2, name: 'Bytte abonnement?' }).element()
  expect(dialog.getAttribute('aria-labelledby')).toBe(title.id)
  const close = screen.getByRole('button', { name: 'Lukk' }).element()
  expect(title.compareDocumentPosition(close) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
})

test('the close button sits in the header itself, with no element of the dialog around it', async () => {
  const screen = await renderThenOpen('<VdDialog v-model:open="open" title="Driftsmelding" />')
  const header = screen.getByRole('heading', { level: 2 }).element().parentElement!
  const root = screen.getByRole('button', { name: 'Lukk' }).element().parentElement!
  expect(root.parentElement).toBe(header)
  expect(root.classList.contains('vd-dialog__close')).toBe(true)
  // It keeps its width when the title is long: the title is what gives way.
  expect(getComputedStyle(root).flexShrink).toBe('0')
})

test('the close button takes its name from closeLabel', async () => {
  const screen = await renderThenOpen('<VdDialog v-model:open="open" title="Driftsmelding" close-label="Lukk meldingen" />')
  await expect.element(screen.getByRole('button', { name: 'Lukk meldingen' })).toBeVisible()
})

test('focus starts on the autofocus element, Tab visits every control and never reaches the page behind, and closing returns focus to the trigger', async () => {
  const screen = await render(Host)
  const trigger = screen.getByRole('button', { name: 'Bytt' })
  await trigger.click()
  await expect.element(screen.getByRole('button', { name: 'Avbryt' })).toHaveFocus()
  // The browser's own modal behaviour: Tab goes through the dialog's controls and, after the last
  // one, out to the browser's own interface (where the page reports <body> as focused) and back
  // to the first. It never reaches the page behind the dialog, which is inert.
  const dialog = screen.getByRole('dialog').element()
  const visited: string[] = []
  for (let i = 0; i < 6; i++) {
    await userEvent.tab()
    const focused = document.activeElement!
    expect(focused === document.body || dialog.contains(focused)).toBe(true)
    if (focused !== document.body) visited.push(focused.getAttribute('aria-label') ?? focused.textContent)
  }
  expect(new Set(visited)).toEqual(new Set(['Lukk', 'Avbryt', 'Bekreft']))
  await userEvent.keyboard('{Escape}')
  await expect.element(trigger).toHaveFocus()
})

test('without an autofocus element, focus goes to the first focusable one', async () => {
  const screen = await renderThenOpen('<VdDialog v-model:open="open" title="Driftsmelding">Tekst</VdDialog>')
  await expect.element(screen.getByRole('button', { name: 'Lukk' })).toHaveFocus()
})

test('Escape and the close button both close it and update the model', async () => {
  const screen = await render(Host)
  await screen.getByRole('button', { name: 'Bytt' }).click()
  // The model follows in the browser's `close` task, after the dialog is gone, so it is waited for.
  const state = screen.getByTestId('open-state')
  await userEvent.keyboard('{Escape}')
  await expect.element(screen.getByRole('dialog')).not.toBeInTheDocument()
  await expect.element(state).toHaveTextContent('false')
  await screen.getByRole('button', { name: 'Bytt' }).click()
  await expect.element(state).toHaveTextContent('true')
  await screen.getByRole('button', { name: 'Lukk' }).click()
  await expect.element(screen.getByRole('dialog')).not.toBeInTheDocument()
  await expect.element(state).toHaveTextContent('false')
})

test('closed and opened again before the close event arrives, it stays open and close is emitted once', async () => {
  const open = ref(false)
  const onClose = vi.fn()
  const screen = await render({
    components: { VdDialog },
    setup: () => ({ open, onClose }),
    template: '<VdDialog v-model:open="open" title="Driftsmelding" @close="onClose">Tekst</VdDialog>',
  })
  const dialog = screen.container.querySelector('dialog')!
  open.value = true
  await nextTick()
  expect(dialog.matches(':modal')).toBe(true)

  // Each tick runs the watcher: the dialog is closed, then shown again, and only after both does
  // the browser send the `close` event of the first.
  open.value = false
  await nextTick()
  expect(dialog.open).toBe(false)
  open.value = true
  await nextTick()
  expect(onClose).not.toHaveBeenCalled()

  await expect.poll(() => onClose.mock.calls.length).toBe(1)
  // Long enough for a second `close` event to arrive, had the first one closed the dialog again.
  await new Promise((resolve) => setTimeout(resolve, 100))
  expect(onClose).toHaveBeenCalledOnce()
  expect(open.value).toBe(true)
  expect(dialog.matches(':modal')).toBe(true)
  expect(isLocked()).toBe(true)
})

test('close is emitted once each time it closes: by Escape, the close button, or the model', async () => {
  const onClose = vi.fn()
  const screen = await render(Host, { props: { onClose } })
  const trigger = screen.getByRole('button', { name: 'Bytt' })
  const dialog = screen.getByRole('dialog')
  press(trigger)
  await expect.element(dialog).toBeVisible()
  await userEvent.keyboard('{Escape}')
  await expect.poll(() => onClose.mock.calls.length).toBe(1)
  press(trigger)
  await expect.element(dialog).toBeVisible()
  press(screen.getByRole('button', { name: 'Lukk' }))
  await expect.poll(() => onClose.mock.calls.length).toBe(2)
  press(trigger)
  await expect.element(dialog).toBeVisible()
  press(screen.getByRole('button', { name: 'Bekreft' }))
  await expect.poll(() => onClose.mock.calls.length).toBe(3)
  await expect.element(screen.getByRole('dialog')).not.toBeInTheDocument()
  expect(onClose).toHaveBeenCalledTimes(3)
})

test('the page behind does not scroll while it is open', async () => {
  const screen = await render(Host)
  await screen.getByRole('button', { name: 'Bytt' }).click()
  expect(getComputedStyle(document.documentElement).overflow).toBe('hidden')
  await userEvent.keyboard('{Escape}')
  // Released in the browser's `close` task.
  await expect.poll(isLocked).toBe(false)
})

test('unmounting an open dialog releases the scroll lock', async () => {
  const screen = await render(Host)
  await screen.getByRole('button', { name: 'Bytt' }).click()
  expect(isLocked()).toBe(true)
  await screen.unmount()
  expect(isLocked()).toBe(false)
})

test('closing one of two open dialogs keeps the scroll lock until the other closes', async () => {
  const screen = await render(TwoDialogs)
  press(screen.getByRole('button', { name: 'Første' }))
  await expect.element(screen.getByRole('dialog', { name: 'Første dialog' })).toBeVisible()
  press(screen.getByRole('button', { name: 'Andre' }))
  await expect.element(screen.getByRole('dialog', { name: 'Andre dialog' })).toBeVisible()
  await userEvent.keyboard('{Escape}')
  await expect.element(screen.getByRole('dialog', { name: 'Andre dialog' })).not.toBeInTheDocument()
  await expect.element(screen.getByRole('dialog', { name: 'Første dialog' })).toBeVisible()
  expect(isLocked()).toBe(true)
  press(screen.getByRole('button', { name: 'Lukk første' }))
  await expect.poll(isLocked).toBe(false)
})

test('unmounting one of two open dialogs keeps the scroll lock while the other is open', async () => {
  const screen = await render(TwoDialogs)
  press(screen.getByRole('button', { name: 'Første' }))
  await expect.element(screen.getByRole('dialog', { name: 'Første dialog' })).toBeVisible()
  press(screen.getByRole('button', { name: 'Andre' }))
  const second = screen.getByRole('dialog', { name: 'Andre dialog' })
  await expect.element(second).toBeVisible()
  // The first dialog is behind the second and inert, so its button is not found by role.
  press(screen.getByText('Fjern andre'))
  await expect.element(second).not.toBeInTheDocument()
  expect(isLocked()).toBe(true)
  await screen.unmount()
  expect(isLocked()).toBe(false)
})

test('mounted with open already true, it is open', async () => {
  const screen = await render(VdDialog, { props: { title: 'Driftsmelding', open: true }, slots: { default: 'Tekst' } })
  await expect.element(screen.getByRole('dialog', { name: 'Driftsmelding' })).toBeVisible()
  expect(isLocked()).toBe(true)
})

// Mounted by hand, not with `render`, so the dialog stays where it was mounted and stays modal.
test.each([false, true])('the server markup is a closed dialog and hydrates without a mismatch, open %s', async (open) => {
  // A render function: the server renderer and a hydrating app do not compile templates here.
  const App = defineComponent(() => {
    const model = ref(open)
    const update = (value: boolean): void => {
      model.value = value
    }
    return () => h(VdDialog, { 'open': model.value, 'onUpdate:open': update, 'title': 'Driftsmelding' }, () => 'Tekst')
  })
  const html = await renderToString(createSSRApp(App))
  expect(html).toContain('<dialog')
  expect(html).not.toMatch(/<dialog[^>]*\sopen/)
  expect(html).not.toContain('vd-dialog-open')
  // Nothing is measured on the server.
  expect(html).not.toMatch(/<dialog[^>]*\sstyle=/)

  const container = document.createElement('div')
  container.innerHTML = html
  document.body.append(container)
  const app = createSSRApp(App)
  onTestFinished(() => {
    app.unmount()
    container.remove()
  })
  // A hydration mismatch is a Vue warning, and a warning fails the test.
  app.mount(container)
  const dialog = container.querySelector('dialog')!
  await expect.poll(() => dialog.matches(':modal')).toBe(open)
  expect(isLocked()).toBe(open)
})

test('the danger tone adds an icon beside the title that assistive technology does not see', async () => {
  const screen = await renderThenOpen(`
    <VdDialog v-model:open="open" title="Vanlig" />
    <VdDialog v-model:open="open" title="Si opp abonnementet?" tone="danger" />
  `)
  // The first dialog is behind the second and inert, so both are taken from the markup.
  const [plain, danger] = screen.container.querySelectorAll('dialog')
  await expect.poll(() => danger!.matches(':modal')).toBe(true)
  const iconsBesideTitle = (dialog: Element): Element[] =>
    [...dialog.querySelectorAll('svg')].filter((svg) => svg.closest('button') === null)
  expect(iconsBesideTitle(plain!)).toHaveLength(0)
  const [icon, ...others] = iconsBesideTitle(danger!)
  expect(others).toHaveLength(0)
  expect(icon!.getAttribute('aria-hidden')).toBe('true')
  expect(icon!.getBoundingClientRect().width).toBeGreaterThan(0)
  expect(getComputedStyle(icon!).color).toBe(tokenColour('color-text-danger'))
  // The name is the title alone.
  expect(danger!.getAttribute('aria-labelledby')).toBe(danger!.querySelector('h2')!.id)
})

test('it has a border, the raised surface, no margin of its own, and the backdrop token behind it', async () => {
  const screen = await renderThenOpen('<VdDialog v-model:open="open" title="Driftsmelding">Tekst</VdDialog>')
  const dialog = screen.getByRole('dialog').element()
  const style = getComputedStyle(dialog)
  expect(style.borderTopStyle).toBe('solid')
  expect(parseFloat(style.borderTopWidth)).toBeGreaterThan(0)
  expect(style.backgroundColor).toBe(tokenColour('color-surface-raised'))
  expect(getComputedStyle(dialog, '::backdrop').backgroundColor).toBe(tokenColour('color-overlay-backdrop'))
  // Centred by the browser's own `margin: auto`: the same space on both sides, none set here.
  const rect = dialog.getBoundingClientRect()
  expect(Math.abs(rect.left - (innerWidth - rect.right))).toBeLessThanOrEqual(1)
})

test('in forced colours the border is still drawn', async () => {
  await cdp().send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] })
  onTestFinished(async () => {
    await cdp().send('Emulation.setEmulatedMedia', { features: [] })
  })
  expect(matchMedia('(forced-colors: active)').matches).toBe(true)
  const screen = await renderThenOpen('<VdDialog v-model:open="open" title="Driftsmelding">Tekst</VdDialog>')
  const style = getComputedStyle(screen.getByRole('dialog').element())
  expect(style.borderTopStyle).toBe('solid')
  expect(parseFloat(style.borderTopWidth)).toBeGreaterThan(0)
  expect(style.borderTopColor).not.toBe(style.backgroundColor)
})

test('in forced colours the danger icon is drawn in the system text colour', async () => {
  await cdp().send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] })
  onTestFinished(async () => {
    await cdp().send('Emulation.setEmulatedMedia', { features: [] })
  })
  expect(matchMedia('(forced-colors: active)').matches).toBe(true)
  const screen = await renderThenOpen(`
    <VdDialog v-model:open="open" title="Si opp abonnementet?" tone="danger">
      <span style="color: CanvasText">Systemfarge</span>
    </VdDialog>
  `)
  const icon = screen.getByRole('dialog').element().querySelector('.vd-dialog__tone-icon')!
  expect(icon.getBoundingClientRect().width).toBeGreaterThan(0)
  expect(getComputedStyle(icon).color).toBe(getComputedStyle(screen.getByText('Systemfarge').element()).color)
})

test('size s is narrower than size m', async () => {
  const screen = await renderThenOpen(`
    <VdDialog v-model:open="open" title="Liten" size="s">Tekst</VdDialog>
    <VdDialog v-model:open="open" title="Middels">Tekst</VdDialog>
  `)
  // The first dialog is behind the second and inert, so both are taken from the markup.
  const [small, medium] = screen.container.querySelectorAll('dialog')
  await expect.poll(() => medium!.matches(':modal')).toBe(true)
  expect(small!.getBoundingClientRect().width).toBeGreaterThan(0)
  expect(small!.getBoundingClientRect().width).toBeLessThan(medium!.getBoundingClientRect().width)
})

test('at 320 pixels wide it fits the viewport, and a tall one opens with its title and its actions in view', async () => {
  await page.viewport(320, 480)
  onTestFinished(async () => {
    await page.viewport(414, 896)
  })
  const screen = await render(Host, { props: { body: 'Abonnementsendringen gjelder fra neste måned. '.repeat(60) } })
  await screen.getByRole('button', { name: 'Bytt' }).click()
  await expect.element(screen.getByRole('button', { name: 'Avbryt' })).toHaveFocus()
  const dialog = screen.getByRole('dialog').element()
  const rect = dialog.getBoundingClientRect()
  expect(rect.left).toBeGreaterThanOrEqual(0)
  expect(rect.right).toBeLessThanOrEqual(320)
  expect(rect.top).toBeGreaterThanOrEqual(0)
  expect(rect.bottom).toBeLessThanOrEqual(480)
  // Nothing sticks out sideways, and the page itself has not grown a scrollbar.
  expect(dialog.scrollWidth).toBeLessThanOrEqual(dialog.clientWidth)
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320)
  expect(dialog.scrollHeight).toBeGreaterThan(dialog.clientHeight)

  const inView = (element: Element): boolean => {
    const box = element.getBoundingClientRect()
    return box.top >= rect.top && box.bottom <= rect.bottom
  }
  const title = screen.getByRole('heading', { level: 2 }).element()
  const cancel = screen.getByRole('button', { name: 'Avbryt' }).element()
  const confirm = screen.getByRole('button', { name: 'Bekreft' }).element()
  // As it opened, with focus on an action and nothing scrolled by the test.
  expect(inView(title)).toBe(true)
  expect(inView(cancel)).toBe(true)
  expect(inView(confirm)).toBe(true)
  // The body does not show through what is held in place.
  for (const part of [title.parentElement!, cancel.parentElement!])
    expect(getComputedStyle(part).backgroundColor).toBe(tokenColour('color-surface-raised'))
  await expectNoAxeViolations()

  // It scrolls from the keyboard, with focus on a control inside it.
  await userEvent.keyboard('{PageDown}')
  await expect.poll(() => dialog.scrollTop).toBeGreaterThan(0)
  dialog.scrollTop = dialog.scrollHeight
  expect(inView(title)).toBe(true)
  expect(inView(confirm)).toBe(true)
  // The end of the body is above the actions, not under them.
  const body = dialog.querySelector('p')!
  expect(body.getBoundingClientRect().bottom).toBeLessThanOrEqual(cancel.parentElement!.getBoundingClientRect().top)
})

test('a body control that Tab brings into view is clear of the header and the actions, and so is its focus ring', async () => {
  await page.viewport(320, 480)
  onTestFinished(async () => {
    await page.viewport(414, 896)
  })
  const screen = await renderThenOpen(`
    <VdDialog v-model:open="open" title="Endre fakturaadresse">
      <p v-for="n in 12" :key="n"><label>Felt {{ n }} <input type="text"></label></p>
      <template #actions>
        <button type="button">Avbryt</button>
        <button type="button">Lagre</button>
      </template>
    </VdDialog>
  `)
  const dialog = screen.getByRole('dialog').element()
  const header = screen.getByRole('heading', { level: 2 }).element().parentElement!
  const actions = screen.getByRole('button', { name: 'Lagre' }).element().parentElement!
  expect(dialog.scrollHeight).toBeGreaterThan(dialog.clientHeight)
  // The heights of the header and the actions are measured after the dialog is first drawn.
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))

  const fieldsVisited = new Set<Element>()
  const expectFocusedFieldInTheClear = (): void => {
    const focused = document.activeElement!
    if (focused.tagName !== 'INPUT') return
    fieldsVisited.add(focused)
    const box = focused.getBoundingClientRect()
    // The ring is drawn outside the field: its width, at its offset.
    const style = getComputedStyle(focused)
    const ring = Number.parseFloat(style.outlineWidth) + Number.parseFloat(style.outlineOffset)
    expect(style.outlineStyle).toBe('solid')
    expect(ring).toBe(5)
    expect(box.top - ring).toBeGreaterThanOrEqual(header.getBoundingClientRect().bottom)
    expect(box.bottom + ring).toBeLessThanOrEqual(actions.getBoundingClientRect().top)
  }
  // Down through the fields to the actions, where each new field comes in at the bottom, and
  // back up, where each comes in at the top.
  for (let i = 0; i < 13; i++) {
    await userEvent.tab()
    expectFocusedFieldInTheClear()
  }
  expect(fieldsVisited.size).toBe(12)
  for (let i = 0; i < 13; i++) {
    await userEvent.tab({ shift: true })
    expectFocusedFieldInTheClear()
  }
})

test('a word in the body that is longer than the room there is breaks, and the dialog does not scroll sideways', async () => {
  await page.viewport(320, 480)
  onTestFinished(async () => {
    await page.viewport(414, 896)
  })
  const screen = await renderThenOpen(`
    <VdDialog v-model:open="open" title="Abonnementsendringsbekreftelse">
      Vi har sendt en abonnementsendringsbekreftelsesmelding-til-fakturamottakeren.
    </VdDialog>
  `)
  const dialog = screen.getByRole('dialog').element()
  expect(dialog.getBoundingClientRect().right).toBeLessThanOrEqual(320)
  expect(dialog.scrollWidth).toBeLessThanOrEqual(dialog.clientWidth)
})

test('a word in the body is hyphenated before it is broken', async () => {
  const screen = await renderThenOpen('<VdDialog v-model:open="open" title="Driftsmelding"><p>Tekst</p></VdDialog>')
  expect(getComputedStyle(screen.getByText('Tekst').element()).hyphens).toBe('auto')
})

test('on a low viewport nothing is held in place, so the body can be scrolled into view', async () => {
  await page.viewport(320, 300)
  onTestFinished(async () => {
    await page.viewport(414, 896)
  })
  const screen = await render(Host, { props: { body: 'Abonnementsendringen gjelder fra neste måned. '.repeat(60) } })
  press(screen.getByRole('button', { name: 'Bytt' }))
  await expect.element(screen.getByRole('dialog')).toBeVisible()
  const dialog = screen.getByRole('dialog').element()
  const title = screen.getByRole('heading', { level: 2 }).element()
  const confirm = screen.getByRole('button', { name: 'Bekreft' }).element()
  expect(getComputedStyle(title.parentElement!).position).toBe('static')
  expect(getComputedStyle(confirm.parentElement!).position).toBe('static')
  // Nothing covers the scroller, so it has no scroll padding either, measured heights or not.
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  expect(getComputedStyle(dialog).scrollPaddingBlockStart).toMatch(/^(auto|0px)$/)
  expect(getComputedStyle(dialog).scrollPaddingBlockEnd).toMatch(/^(auto|0px)$/)
  const rect = dialog.getBoundingClientRect()
  expect(rect.bottom).toBeLessThanOrEqual(300)
  dialog.scrollTop = 0
  expect(title.getBoundingClientRect().top).toBeGreaterThanOrEqual(rect.top)
  expect(confirm.getBoundingClientRect().top).toBeGreaterThan(rect.bottom)
  dialog.scrollTop = dialog.scrollHeight
  expect(confirm.getBoundingClientRect().bottom).toBeLessThanOrEqual(rect.bottom)
  expect(title.getBoundingClientRect().bottom).toBeLessThan(rect.top)
})

test('it opens with a transition, and with reduced motion without one', async () => {
  const screen = await renderThenOpen('<VdDialog v-model:open="open" title="Driftsmelding">Tekst</VdDialog>')
  const dialog = screen.getByRole('dialog').element()
  expect(getComputedStyle(dialog).transitionDuration).not.toBe('0s')
  expect(getComputedStyle(dialog, '::backdrop').transitionDuration).not.toBe('0s')

  await cdp().send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
  onTestFinished(async () => {
    await cdp().send('Emulation.setEmulatedMedia', { features: [] })
  })
  expect(matchMedia('(prefers-reduced-motion: reduce)').matches).toBe(true)
  expect(getComputedStyle(dialog).transitionDuration).toBe('0s')
  expect(getComputedStyle(dialog, '::backdrop').transitionDuration).toBe('0s')
})

const examples = import.meta.glob('./examples/*.vue', { eager: true, import: 'default' })

// Without this, a pattern that matches nothing would register no tests and pass.
test('has example files', () => {
  expect(Object.keys(examples).sort()).toEqual([
    './examples/confirm.vue',
    './examples/destructive.vue',
    './examples/with-form.vue',
  ])
})

test.each(Object.entries(examples))('example %s has no axe violations with its dialog open', async (_name, Example) => {
  const screen = await render(Example)
  // Closed, the only button in the page is the one that opens the dialog.
  press(screen.getByRole('button'))
  await expect.element(screen.getByRole('dialog')).toBeVisible()
  await expectNoAxeViolations()
})

test.each(['./examples/confirm.vue', './examples/destructive.vue'])('example %s puts focus on the action that changes nothing', async (name) => {
  const screen = await render(examples[name])
  press(screen.getByRole('button'))
  await expect.element(screen.getByRole('button', { name: 'Avbryt' })).toHaveFocus()
})

test('the form example puts focus in its first field, and its save button submits the form', async () => {
  const screen = await render(examples['./examples/with-form.vue'])
  press(screen.getByRole('button'))
  await expect.element(screen.getByRole('textbox', { name: 'Fornavn' })).toHaveFocus()
  press(screen.getByRole('button', { name: 'Lagre' }))
  await expect.element(screen.getByRole('dialog')).not.toBeInTheDocument()
})
