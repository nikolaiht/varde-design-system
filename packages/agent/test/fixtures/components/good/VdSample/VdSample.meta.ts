import type { ComponentMeta } from '../../../../../../vue/src/internal/meta'
import type { VdSampleProps } from './VdSample.vue'

export default {
  purpose: 'A sample that shows a label.',
  useWhen: ['A test needs a component.'],
  avoidWhen: [{ situation: 'A real screen needs a component.', instead: 'structural HTML with tokens' }],
  accessibility: ['Give it a label that says what it is.'],
  composition: ['It stands alone.'],
  replaces: [{ element: 'input', where: [{ attribute: 'type', values: ['text'], orMissing: true }] }, { element: 'output' }],
  props: { label: 'Keep it to a few words.' },
  slots: { footer: 'One line of text.' },
  events: { choose: 'Fires once for each click.' },
  examples: [{ file: 'basic', title: 'Basic', shows: 'The sample with a label.' }],
} satisfies ComponentMeta<VdSampleProps>
