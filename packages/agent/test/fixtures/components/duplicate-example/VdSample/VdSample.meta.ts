import type { ComponentMeta } from '../../../../../../vue/src/internal/meta'
import type { VdSampleProps } from './VdSample.vue'

export default {
  purpose: 'A sample that shows a label.',
  useWhen: ['A test needs a component.'],
  avoidWhen: [{ situation: 'A real screen needs a component.', instead: 'structural HTML with tokens' }],
  accessibility: ['Give it a label that says what it is.'],
  composition: ['It stands alone.'],
  replaces: [],
  examples: [
    { file: 'basic', title: 'Basic', shows: 'The sample with a label.' },
    { file: 'extra', title: 'Extra', shows: 'The sample with another label.' },
    // `basic` is listed a second time.
    { file: 'basic', title: 'Basic again', shows: 'The sample with a label, once more.' },
  ],
} satisfies ComponentMeta<VdSampleProps>
