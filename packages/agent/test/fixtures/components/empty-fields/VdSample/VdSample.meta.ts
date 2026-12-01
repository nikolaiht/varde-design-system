import type { ComponentMeta } from '../../../../../../vue/src/internal/meta'
import type { VdSampleProps } from './VdSample.vue'

// The type accepts all of this. What it says nothing about is whether a field has been filled in.
export default {
  purpose: ' ',
  useWhen: [],
  avoidWhen: [{ situation: 'A real screen needs a component.', instead: 'structural HTML with tokens' }],
  accessibility: [],
  composition: ['It stands alone.'],
  replaces: [],
  examples: [{ file: 'basic', title: 'Basic', shows: 'The sample with a label.' }],
} satisfies ComponentMeta<VdSampleProps>
