import type { ComponentMeta, ReplacedElement } from '../../../../../../vue/src/internal/meta'
import type { VdSampleProps } from './VdSample.vue'

export default {
  purpose: 'A sample that shows a label.',
  useWhen: ['A test needs a component.'],
  avoidWhen: [{ situation: 'A real screen needs a component.', instead: 'structural HTML with tokens' }],
  accessibility: ['Give it a label that says what it is.'],
  composition: ['It stands alone.'],
  // The cast is what a mistyped key gets past where the type is not looking.
  replaces: [
    { element: 'input', where: [{ attribute: 'type', values: ['text'], orMising: true }] },
    { element: 'output', when: [] },
  ] as unknown as ReplacedElement[],
  examples: [{ file: 'basic', title: 'Basic', shows: 'The sample with a label.' }],
} satisfies ComponentMeta<VdSampleProps>
