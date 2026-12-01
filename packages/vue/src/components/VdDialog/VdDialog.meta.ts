import type { ComponentMeta } from '../../internal/meta'
import type { VdDialogProps } from './VdDialog.vue'

export default {
  purpose: 'A modal dialog with a title, a body and actions.',
  useWhen: [
    'Asking the user to confirm a change before it is made, such as forwarding all calls, with what it means and how it is undone in the body.',
    'Asking the user to confirm something that cannot be undone, such as deleting a voicemail greeting or removing a number that calls are forwarded to: `tone="danger"`.',
    'A short form that belongs to the page under it, such as changing a display name.',
  ],
  avoidWhen: [
    { situation: 'A message that needs no answer.', instead: 'VdAlert' },
    {
      situation: 'Telling the user how something went, such as "Kontaktvalgene dine er lagret."',
      instead: 'VdAlert with `announce`, on the page',
    },
    {
      situation: 'A long form, or a flow of several steps, such as reporting damage to a phone.',
      instead: 'A page of its own, with the fields in a VdStack',
    },
    { situation: 'Help with one field.', instead: 'The `description` prop of the field: VdTextField, VdRadioGroup or VdSwitch' },
  ],
  accessibility: [
    'The title of a `danger` dialog names the consequence ("Slette hilsenen?"), and the confirm button repeats the verb ("Slett"), not "OK" or "Ja".',
    'Put `autofocus` on the button that changes the least, usually the one that cancels, or on the first field when the dialog holds a form. Without `autofocus`, focus starts on the close button.',
    'The user can always close the dialog with Escape or with the close button, and the close button cannot be stopped. So a close that did not come from the confirm button means the user said no: nothing is changed.',
    'The title is an `<h2>`. A heading in the body is a `VdHeading` with `level` 3 or below.',
  ],
  composition: [
    'Bind `v-model:open` and open the dialog by setting it to `true` from the click of a `VdButton`. Focus goes back to that button when the dialog closes.',
    'The answers are `VdButton`s in the `actions` slot: the one that cancels first, the one that confirms last. A button does not close the dialog by itself: each sets `open` to `false` in its click handler.',
    'The button that confirms has `variant="primary"`, or `variant="danger"` in a dialog with `tone="danger"`.',
    'With a form in the body, give the `<form>` an `id` and the saving `VdButton` in `actions` `type="submit"` and `form` with that id. Close the dialog in the submit handler of the form.',
    'The body is `VdText`, or fields in a `VdStack`. The dialog sets the padding around it.',
  ],
  replaces: [{ element: 'dialog' }],
  props: {
    title: 'Write it as the question the buttons answer ("Viderekoble alle anrop?"), or as the name of the task for a form ("Endre visningsnavn").',
    tone: '`danger` adds an icon beside the title and nothing else. The confirm button gets its `variant="danger"` from you.',
    closeLabel: 'The default, "Lukk", is Norwegian. Replace it on a page in another language.',
    size: '`s` for a question with a sentence or two under it. Keep `m` for a form.',
  },
  slots: {
    actions: 'Leave it out only for a dialog that is closed with the close button alone.',
  },
  events: {
    close:
      'It fires however the dialog closes, also after the confirm button has set `open` to `false`, so it does not say what the user answered. Do the action in the click handler of the confirm button, and use `close` to tidy up, such as clearing a form.',
  },
  examples: [
    {
      file: 'confirm',
      title: 'Confirm',
      shows: 'A size `s` dialog that asks before calls are forwarded, with focus starting on the button that cancels.',
    },
    {
      file: 'destructive',
      title: 'Destructive',
      shows: 'A `danger` dialog whose title names the consequence and whose `danger` button repeats the verb, with focus starting on the button that cancels.',
    },
    {
      file: 'with-form',
      title: 'With a form',
      shows: 'A dialog with two fields, focus starting in the first, and a save button in `actions` that submits the form through its `form` attribute.',
    },
  ],
} satisfies ComponentMeta<VdDialogProps>
