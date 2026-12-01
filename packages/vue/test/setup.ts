// What every test page loads, in the order an application loads it: the tokens, the base styles,
// then the styles the components share.
import '@varde/tokens/tokens.css'
import '@varde/tokens/base.css'
import '../src/internal/shared.css'
import { afterEach } from 'vitest'
import { recordConsoleCalls, takeConsoleCalls } from './console'

// A test that writes a warning or an error to the console fails, Vue warnings included. A test
// that means to cause one takes it with `takeConsoleCalls()` and asserts on it.
recordConsoleCalls()

// The copy in the tests and the examples is Norwegian bokmål, and the test page says so, as the
// page of an application does. Hyphenation and screen readers both go by it.
document.documentElement.lang = 'nb'

afterEach(() => {
  const calls = takeConsoleCalls()
  if (calls.length > 0) throw new Error(`The test wrote to the console:\n\n${calls.join('\n\n')}`)
})
