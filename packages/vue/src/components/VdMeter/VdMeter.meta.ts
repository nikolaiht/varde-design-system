import type { ComponentMeta } from '../../internal/meta'
import type { VdMeterProps } from './VdMeter.vue'

export default {
  purpose: 'A bar that shows a value within a range, with the value as text.',
  useWhen: [
    'How much of a quota is used, such as minutes of calls abroad or text messages sent.',
    'A quota the user should be warned about before it is used up: set `thresholds`, and the meter turns to the warning and the danger tone by itself.',
  ],
  avoidWhen: [
    {
      situation: 'An amount with no upper limit, such as minutes of calls with no limit, or what a repair comes to.',
      instead: 'VdText',
    },
    {
      situation: 'How far a task has come, such as an upload or the steps of an insurance claim.',
      instead:
        'structural HTML with tokens: a native `<progress>` element with a visible `<label>`. A meter measures an amount in a range, and is not a progress indicator.',
    },
    {
      situation: 'Showing that the action of a button is under way, with no measure of how far it has come.',
      instead: 'VdButton with `loading`',
    },
    {
      situation: 'Telling the user that a limit is reached, with something to do about it.',
      instead: 'VdAlert with a button in `actions`, beside the meter',
    },
    {
      situation: 'Letting the user choose an amount.',
      instead: 'structural HTML with tokens: an `<input type="range">` with a `<label>`.',
    },
  ],
  accessibility: [
    '`valueText` says the value in words with units ("212 av 300 minutter"). It is what is shown beside the label and what is read out, so a bare number or a percentage is not enough.',
    'Write a `label` that says what is measured ("Ringeminutter til utlandet"). Two meters on one page need different labels.',
    'A meter that turns to the warning or the danger tone is not read out when it changes. Where the user has to be told at once, show a `VdAlert` with `announce` as well.',
    'Replace `toneLabels` when the default wording, "Nærmer seg grensen" and "Grensen er nådd", is wrong for what is measured, or when the page is not in Norwegian.',
  ],
  composition: [
    'A meter is as wide as what it sits in. Put it in a `VdCard` with a `heading` that says what the card is about.',
    'Put several meters in a `VdStack`, each with a `label` of its own.',
  ],
  replaces: [{ element: 'meter' }],
  props: {
    value:
      'Pass `undefined` while the value is unknown, for example before the minutes used have loaded, and say so in `valueText` ("Henter ringeminutter"). The label and the text are then shown with an empty bar that is not presented as a meter. Do not pass 0: it says that nothing is used.',
    max: 'The whole quota, in the same unit as `value`: `:value="212"` and `:max="300"` for 212 of 300 minutes.',
    thresholds:
      'The numbers are shares of the range, not amounts: `{ warning: 0.75, danger: 0.95 }` warns at 225 of 300 minutes. Without `thresholds` the meter never changes tone.',
  },
  examples: [
    { file: 'basic', title: 'Basic', shows: 'A meter with a label, a value, a maximum and the value in words, and no thresholds.' },
    { file: 'danger', title: 'Danger', shows: 'A meter that is full and has reached its `danger` threshold, with the danger icon beside the value text.' },
    {
      file: 'in-a-card',
      title: 'In a card',
      shows: 'Two meters in a `VdStack` in a `VdCard` with a heading, one of them past its `warning` threshold.',
    },
    { file: 'warning', title: 'Warning', shows: 'A meter at 78 percent with a `warning` threshold at 0.75, with the warning icon beside the value text.' },
  ],
} satisfies ComponentMeta<VdMeterProps>
