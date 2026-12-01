import type { ComponentMeta } from '../../internal/meta'
import type { VdCardProps } from './VdCard.vue'

export default {
  purpose: 'A bordered surface that groups content, with an optional heading and link.',
  useWhen: [
    'A summary of one thing among several, such as an insurance with its price and the state of its claim, or one help topic.',
    'A list of things that each lead to a page of their own, such as the topics of a help page: one card for each with `as="li"` and `href`, in a `VdStack` with `as="ul"`.',
    'A part of a page that is set apart from the rest, such as the opening hours of customer service: `as="section"` with a `heading`.',
  ],
  avoidWhen: [
    { situation: 'Only spacing or lining up content, with no border around it.', instead: 'VdStack' },
    { situation: 'A message that needs the user\'s attention.', instead: 'VdAlert' },
    { situation: 'A link that should look like an action.', instead: 'VdButton with `href`' },
    {
      situation: 'Cards the user picks one of, such as choosing where a repaired phone is delivered.',
      instead: 'VdRadioGroup, with a `description` on each option',
    },
    {
      situation: 'A whole card that does something other than go to a page when it is clicked.',
      instead: 'VdButton in the `footer` slot of the card',
    },
    {
      situation: 'A group inside a card.',
      instead: 'VdHeading and VdStack inside the card: a card does not go inside a card.',
    },
  ],
  accessibility: [
    'Set `headingLevel` by the outline of the page: one level below the heading of the section the card is in. All the cards of a list have the same level.',
    'In a card with `href` the heading is the text of the link, so write a `heading` that says where it leads ("Mobilforsikring"), not "Se mer".',
    'Use `as="li"` only for a card that is a direct child of a list, such as a `VdStack` with `as="ul"`.',
    'Text in a card with `href` cannot be selected with the pointer, so do not put anything the user needs to copy there, such as a customer number.',
    'When an action in a card removes or replaces the control that had focus, such as a button that is gone once what it did is done, move focus to the card with its exposed `focus()` after the next tick: the heading of the card is read out, the Tab key goes on from it, and it is still no stop for the Tab key. It needs a `heading`.',
  ],
  composition: [
    'In a card that is a link (`href`), a button or another link belongs in the `footer` slot, not in the body. The area of the link lies over the body, so a click on a control there follows the link.',
    'Pass the heading through `heading` and `headingLevel`. Do not put a `VdHeading` first in the body in its place: only the `heading` prop can be the link.',
    'The body does not space its children. Put more than one child, such as two `VdMeter`s or several `VdText`s, in a `VdStack`.',
    'The footer does not space its children either. Put more than one `VdButton` there in a `VdStack` with `direction="horizontal"` and `wrap`.',
    'In a card with `href`, each direct child of the footer takes the clicks on its whole box, and the rest of the footer still follows the link. A `VdButton` is only as wide as its label, so the space beside it follows the link. A `VdStack` is as wide as the card, so with one around the buttons the space beside them no longer does. Wrap only the controls, not a row of the full width, where that space should still follow the link.',
    'A card sets no width and no margin around itself. Put cards in a `VdStack` and space them with its `gap`.',
  ],
  replaces: [],
  props: {
    as: '`article` for a card that is a whole item on its own, such as one insurance. `section` for a part of the page, with a `heading`.',
    surface: 'Use `subtle` for a card that matters less than the cards beside it.',
    href: 'The types refuse `href` without `heading`. The card is an ordinary link: it follows the `href` and emits no event.',
  },
  slots: {
    footer: 'For the actions on what the card shows, such as "Last opp kvittering" or "Endre viderekoblingen".',
  },
  examples: [
    {
      file: 'as-link',
      title: 'As a link',
      shows: 'A card with `href` that leads to an insurance, with a button in the `footer` slot that takes its own clicks.',
    },
    { file: 'basic', title: 'Basic', shows: 'A card with only text in it: no heading, no link and no footer.' },
    {
      file: 'focus-after-an-action',
      title: 'Focus after an action',
      shows: 'A card with a button in the `footer` slot that is gone once it is pressed, and the heading of the card, which is given focus with `focus()` after the next tick.',
    },
    {
      file: 'in-a-list',
      title: 'In a list',
      shows: 'Three linked cards with `as="li"` in a `VdStack` with `as="ul"`, each with a level 3 heading.',
    },
    {
      file: 'with-heading-and-footer',
      title: 'With a heading and a footer',
      shows: 'A `section` card on the `subtle` surface with a heading, a line of text and a primary button in the footer.',
    },
  ],
} satisfies ComponentMeta<VdCardProps>
