import type { ComponentMeta } from '../../../../../../vue/src/internal/meta'
import type { VdSampleProps } from './VdBroken.vue'

/** Throws when the file is loaded: the type check has nothing to say about it. */
function unfinished(): never {
  throw new Error('The examples are not written yet.')
}

export default {
  purpose: 'A sample that shows a label.',
  useWhen: ['A test needs a component.'],
  avoidWhen: [{ situation: 'A real screen needs a component.', instead: 'structural HTML with tokens' }],
  accessibility: ['Give it a label that says what it is.'],
  composition: ['It stands alone.'],
  replaces: [],
  examples: unfinished(),
} satisfies ComponentMeta<VdSampleProps>
