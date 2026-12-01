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
    // There is no `examples/advanced.vue`.
    { file: 'advanced', title: 'Advanced', shows: 'The sample with everything set.' },
  ],
} satisfies ComponentMeta<VdSampleProps>
