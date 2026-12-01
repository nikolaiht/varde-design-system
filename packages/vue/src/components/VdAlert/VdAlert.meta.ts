import type { ComponentMeta } from '../../internal/meta'
import type { VdAlertProps } from './VdAlert.vue'

export default {
  purpose: 'A message with a tone: info, success, warning or danger.',
  useWhen: [
    'Something on the page needs the user\'s attention, such as an insurance claim that lacks a receipt or minutes of calls abroad that are nearly used up: `tone="warning"` or `tone="danger"`, with a button in the `actions` slot when there is something to do about it.',
    'The result of something the user just did, such as "Kontaktvalgene dine er lagret." or "Nummeret ble ikke flyttet": set `announce` and show the alert with `open`.',
    'A notice that changes nothing for the user now, such as the opening hours of customer service: the default tone, `info`.',
  ],
  avoidWhen: [
    {
      situation: "A field's validation error.",
      instead:
        "VdTextField or VdRadioGroup: a field's validation error goes in the field's `error` prop, not in an alert.",
    },
    { situation: 'A question the user has to answer before something is done.', instead: 'VdDialog' },
    {
      situation: 'A status in a line of text, such as "Godkjent" on an insurance claim, with no box around it.',
      instead: 'VdText with `tone`',
    },
    { situation: 'How much of a quota is used.', instead: 'VdMeter with `thresholds`' },
    { situation: 'A box that groups content and is not a message.', instead: 'VdCard' },
  ],
  accessibility: [
    'An alert that should be announced when it appears is always rendered, and shown with `open`. Rendering it with `v-if` means it is not announced: the live region has to be in the page before the message is put into it.',
    'Choose `announce` by how much the message may interrupt: `polite` for a result the user can hear when the screen reader has finished ("Kontaktvalgene dine er lagret."), `assertive` only for something that stops what the user is doing ("Nummeret ble ikke flyttet"). Leave it `off` for an alert that is on the page when the page loads.',
    'Write a message that says what happened and what the user can do about it. The tone label ("Advarsel", "Feil") is read out before it, so do not repeat that word.',
  ],
  composition: [
    'What the user can do about the message is one or two `VdButton`s in the `actions` slot.',
    'The message is plain text in the default slot. It needs no `VdText` around it.',
    'A closed alert takes no room and adds no gap in a `VdStack`, so put an announced alert where it is to appear, between its neighbours, and leave it there.',
  ],
  replaces: [],
  props: {
    announce:
      'The role it sets is on an element that is always in the page, so the value can stay the same while `open` changes.',
    open: 'Only an alert that appears after the page has loaded needs it. An alert that is always shown leaves it out.',
    title: 'A summary of a few words, with the detail in the default slot. A title without a message is also a whole alert.',
    toneLabel:
      'Replace the default when it is the wrong word for the message, for example a `danger` alert that is not an error ("Viktig"), or when the page is not in Norwegian.',
  },
  slots: {
    actions:
      'In an announced alert the labels of the buttons are read out with the message, so keep them short ("Last opp kvittering").',
  },
  examples: [
    {
      file: 'announced-assertively',
      title: 'Announced assertively',
      shows: 'A `danger` alert with `announce="assertive"` that is in the page from the start and opened with `open` when moving a number fails.',
    },
    {
      file: 'announced-politely',
      title: 'Announced politely',
      shows: 'A `success` alert with `announce="polite"` that is opened with `open` when the user saves.',
    },
    {
      file: 'long-text',
      title: 'Long text',
      shows: 'A title, a message and two actions with long words, which wrap inside the alert.',
    },
    { file: 'tones', title: 'Tones', shows: 'The four tones, info, success, warning and danger, in a stack.' },
    {
      file: 'with-title-and-action',
      title: 'With a title and an action',
      shows: 'A warning about an insurance claim that lacks a receipt, with a title, a message and a button that uploads it.',
    },
  ],
} satisfies ComponentMeta<VdAlertProps>
