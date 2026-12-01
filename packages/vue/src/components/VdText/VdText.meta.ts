import type { ComponentMeta } from '../../internal/meta'
import type { VdTextProps } from './VdText.vue'

export default {
  purpose: 'A run of body text in a chosen size, tone and weight.',
  useWhen: [
    'A paragraph of text on a page, in a `VdCard` or in a `VdDialog`, such as what an insurance covers.',
    'A line that matters less than the text around it, such as when the state of a claim was last updated: `size="s"` with `tone="subtle"`.',
    'A status in words, such as "Skademeldingen er godkjent.": `tone="success"`, `tone="warning"` or `tone="danger"`.',
    'A part of a sentence that stands out, such as an amount: `as="strong"`, or `as="span"` with a `weight`.',
  ],
  avoidWhen: [
    { situation: 'Text that heads a section.', instead: 'VdHeading: text that is a heading is `VdHeading`.' },
    {
      situation: 'A message that needs the user\'s attention, with an icon and a box.',
      instead: 'VdAlert',
    },
    {
      situation: 'The label, the help text or the error of a field.',
      instead: 'The `label`, `description` and `error` props of VdTextField and VdRadioGroup',
    },
    { situation: 'A link.', instead: 'structural HTML with tokens: an `<a>`, which can sit inside a VdText.' },
  ],
  accessibility: [
    'A `tone` is a colour and nothing more, so the words have to say what it means on their own: "Fristen for kvitteringen gikk ut 3. mars.", not a red date.',
    'Set `as` to what the text is: `p` for a paragraph, `span` for a part of a sentence, `strong` for something that matters, `small` for a note.',
    'The default element is a paragraph, and a paragraph cannot hold another. A VdText inside a VdText has `as="span"`, `as="strong"` or `as="small"`.',
  ],
  composition: [
    'A VdText has no margin of its own. Put several in a `VdStack` and space them with its `gap`.',
    'What is not passed is inherited, so a VdText without `tone` or `size` looks like the text of what it sits in.',
    'For a part of a sentence in another tone or weight, put a VdText with `as="span"` inside the VdText of the sentence.',
  ],
  replaces: [],
  props: {
    tone: '`danger` for what is wrong or overdue, `warning` for what soon will be, `success` for what went well, and `subtle` for what matters less.',
    size: '`s` for a note under other text, `l` for the one sentence a card or a page opens with.',
  },
  examples: [
    {
      file: 'sizes-and-tones',
      title: 'Sizes and tones',
      shows: 'Six lines in a stack: large, default, small and subtle, and one in each of the success, warning and danger tones with medium weight.',
    },
  ],
} satisfies ComponentMeta<VdTextProps>
