import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { expectNoAxeViolations } from './a11y'

/**
 * Registers the tests every component has for its example files: that there are some, and that
 * each one, rendered on its own, has no axe violations in the light or the dark theme.
 *
 * Pass it the component's examples, loaded where the test file is:
 *
 *     testExamplesHaveNoAxeViolations(import.meta.glob('./examples/*.vue', { eager: true, import: 'default' }))
 *
 * The `import.meta.glob` call has to be written in the test file itself, because Vite resolves
 * the pattern against the file the call is in.
 */
export function testExamplesHaveNoAxeViolations(examples: Record<string, unknown>): void {
  // Without this, a pattern that matches nothing would register no tests and pass.
  test('has example files', () => {
    expect(Object.keys(examples)).not.toEqual([])
  })

  test.each(Object.entries(examples))('example %s has no axe violations', async (_name, Example) => {
    await render(Example)
    await expectNoAxeViolations()
  })
}
