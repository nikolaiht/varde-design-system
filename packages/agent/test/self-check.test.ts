import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'
import { check } from '../src/guardrails/check.ts'
import { formatText } from '../src/guardrails/format.ts'

// The guardrails over what this repository itself shows an application how to write: the examples
// of every component, the gallery, and the Nuxt application of the tests. An example with a
// finding would teach what the guardrails then refuse. The components themselves are not checked:
// they are where the raw elements and the internal classes belong.

const VUE_PACKAGE = fileURLToPath(new URL('../../vue', import.meta.url))

test('the examples, the gallery and the Nuxt fixture have no findings', async () => {
  const components = await readdir(join(VUE_PACKAGE, 'src/components'))
  const examples = components.map((component) => `src/components/${component}/examples`)
  const result = await check({ cwd: VUE_PACKAGE, paths: [...examples, 'gallery', 'test/fixtures/nuxt-app'] })
  // The text of the findings is what a failure shows.
  expect(formatText({ ...result, filesChecked: 1 })).toBe('No findings in 1 file.')
  // Every component has examples, the gallery is one file, and the fixture has its pages.
  expect(result.filesChecked).toBeGreaterThan(components.length + 1)
  expect(result).not.toHaveProperty('warning')
})
