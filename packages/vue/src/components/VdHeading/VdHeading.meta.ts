import type { ComponentMeta } from '../../internal/meta'
import type { VdHeadingProps } from './VdHeading.vue'

export default {
  purpose: 'A heading, level 1 to 6, with its size set apart from its level.',
  useWhen: [
    'The title of a page, such as "Bruk i utlandet": `level` 1, once on the page.',
    'The heading of a section of a page, such as "Priser utenfor EU og EØS" under it: `level` 2, and 3 for a part of that section.',
    'A heading that has to look smaller or larger than its level does by default, such as a level 2 heading in a narrow column: set `size`.',
  ],
  avoidWhen: [
    {
      situation: 'Text that is large or bold and does not head a section, such as an amount or a price.',
      instead: 'VdText with `size` and `weight`',
    },
    { situation: 'The heading of a card.', instead: 'VdCard with `heading` and `headingLevel`' },
    { situation: 'The title of a dialog.', instead: 'VdDialog with `title`' },
    { situation: 'The question above a group of options.', instead: 'VdRadioGroup with `legend`' },
    { situation: 'The summary line of a message.', instead: 'VdAlert with `title`' },
  ],
  accessibility: [
    '`level` follows the document outline and never skips a level. Use `size` to change how it looks.',
    'A page has one heading of `level` 1, and it says what the page is.',
    'Write a heading that names what follows it. A screen reader user moves through a page by its headings.',
    'When the content of the page is replaced, such as a form by its receipt, move focus to the heading of the new content with its exposed `focus()`: it is read out, the Tab key goes on from it, and it is still no stop for the Tab key.',
  ],
  composition: [
    'Put a heading and what it heads in a `VdStack`. The heading has no margin of its own, so the `gap` of the stack is the space under it.',
    'In the body of a `VdDialog`, start at `level` 3: the title of the dialog is level 2. In a `VdCard`, start one level below its `headingLevel`.',
    'A long word in a heading is hyphenated by the language of the page, so set `lang` on the document (`<html lang="nb">`).',
  ],
  replaces: [
    { element: 'h1' },
    { element: 'h2' },
    { element: 'h3' },
    { element: 'h4' },
    { element: 'h5' },
    { element: 'h6' },
  ],
  props: {
    level: 'Bind it as a number: `:level="2"`.',
    size: 'Leave it out unless the default for the level is wrong for the room the heading has.',
  },
  examples: [
    {
      file: 'focus-after-content-changes',
      title: 'Focus after the content changes',
      shows: 'A button that replaces the content it is in, and the heading of the new content, which is given focus with `focus()` after the next tick.',
    },
    {
      file: 'level-and-size',
      title: 'Level and size',
      shows: 'A level 1 and a level 2 heading that are each given a smaller `size` than their level has by default.',
    },
    { file: 'levels', title: 'Levels', shows: 'The six levels in order, each in the size it has by default.' },
  ],
} satisfies ComponentMeta<VdHeadingProps>
