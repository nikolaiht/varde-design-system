import type { ComponentMeta } from '../../internal/meta'
import type { VdStackProps } from './VdStack.vue'

export default {
  purpose: 'A layout that places its children in a row or a column with a gap between them.',
  useWhen: [
    'The parts of a page or of a section under each other: a heading, text, cards, the fields of a form.',
    'Buttons side by side that move to a new line where the screen is too narrow: `direction="horizontal"` with `wrap`.',
    'A list of like things, such as help topics or the cards of several insurance claims: `as="ul"` with an `<li>` or a `VdCard` with `as="li"` for each.',
    'A label at one end of a line and a value at the other, such as "Pris per minutt" and an amount: `direction="horizontal"` with `justify="between"`.',
  ],
  avoidWhen: [
    {
      situation: 'Spacing children apart with margins on them.',
      instead: 'VdStack with `gap`: no margins on children to space them. Use `gap`.',
    },
    { situation: 'A group with a border or a surface of its own.', instead: 'VdCard' },
    {
      situation: 'Columns that line up across several rows.',
      instead: 'structural HTML with tokens: a CSS grid on an element of your own, with `gap: var(--vd-space-m)`.',
    },
    {
      situation: 'Padding around content, or a largest width for a page.',
      instead: 'structural HTML with tokens: an element of your own with a class that sets `padding: var(--vd-space-m)` or `max-inline-size: var(--vd-size-content-max)`.',
    },
  ],
  accessibility: [
    'Children are read in the order they are written, which is the order they are shown in. Write them in the order they are to be read.',
    'Set `as` to what the group is: `ul` or `ol` for a list, with every direct child an `<li>`, and `section` or `nav` for a part of the page. Give a `nav` an `aria-label`.',
  ],
  composition: [
    'Nest stacks to get two distances: an outer stack with a large `gap` between the sections of a page, and an inner stack with a small `gap` inside each.',
    'The stack takes away the margin of each direct child, so the `gap` is the whole distance. A child can still set a margin with a class of its own, such as `margin-inline-start: auto` to push itself to the far end of a row.',
    'Other attributes, such as `aria-label` and `class`, go to the element the stack renders.',
  ],
  replaces: [],
  props: {
    gap: 'One of `2xs`, `xs`, `s`, `m`, `l`, `xl`, `2xl`, `3xl`. Small between things that belong together, such as a heading and its text, and large between sections.',
    align:
      'With the default `stretch`, each child of a vertical stack is as wide as the stack. Use `start` to keep a child, such as a `VdButton`, at its own width.',
    wrap: 'Set it on a horizontal stack unless its children are sure to fit on a screen 320 pixels wide. Without it they are squeezed, and then stick out of the stack.',
  },
  examples: [
    {
      file: 'horizontal-wrap',
      title: 'Horizontal, wrapping',
      shows: 'A list rendered with `as="ul"` whose items sit side by side and continue on a new line where they do not fit.',
    },
    { file: 'vertical', title: 'Vertical', shows: 'A heading and two lines of text under each other with a small gap.' },
  ],
} satisfies ComponentMeta<VdStackProps>
