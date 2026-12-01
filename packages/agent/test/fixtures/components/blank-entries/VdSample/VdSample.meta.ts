import type { ComponentMeta } from '../../../../../../vue/src/internal/meta'
import type { VdSampleProps } from './VdSample.vue'

// Each list has an entry, and one entry in each says nothing.
export default {
  purpose: 'A sample that shows a label.',
  useWhen: ['A test needs a component.', ' '],
  avoidWhen: [{ situation: 'A real screen needs a component.', instead: 'structural HTML with tokens' }],
  accessibility: [''],
  composition: ['It stands alone.', '\n'],
  replaces: [],
  examples: [{ file: 'basic', title: 'Basic', shows: 'The sample with a label.' }],
} satisfies ComponentMeta<VdSampleProps>
