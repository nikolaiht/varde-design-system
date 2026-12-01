import type { ComponentMeta } from '../../internal/meta'
import type { VdRadioGroupProps } from './VdRadioGroup.vue'

export default {
  purpose: 'A group of radio buttons with a legend.',
  useWhen: [
    'Choosing one of a few options that should all be in view, such as how the user is contacted or where a repaired phone is delivered.',
    'Choosing between things that each need a line of explanation, such as destinations with their prices: give each option a `description`.',
    'A yes or no that is sent with the rest of a form: two options.',
  ],
  avoidWhen: [
    { situation: 'A setting that is on or off and takes effect at once.', instead: 'VdSwitch' },
    { situation: 'Text the user types.', instead: 'VdTextField' },
    {
      situation: 'Choosing several of the options, or ticking one box such as accepting terms.',
      instead: 'structural HTML with tokens: an `<input type="checkbox">` with a `<label>`, in a `<fieldset>` when there are several.',
    },
    {
      situation: 'Choosing one of many options, such as a country.',
      instead: 'structural HTML with tokens: a `<select>` with a `<label>`.',
    },
  ],
  accessibility: [
    'After a failed submit, move focus to the first invalid field with its exposed `focus()`.',
    'Write `legend` as the question ("Hvordan skal vi kontakte deg?") and each `label` as an answer to it.',
    'Write `error` as what to do ("Velg hvor du skal reise."), and clear it when an option is chosen.',
    'Say why an option is disabled in its `description` ("Ikke tilgjengelig der du bor.").',
  ],
  composition: [
    'Bind the chosen value with `v-model`. It is `undefined` until the user has chosen, unless you start it at the `value` of an option.',
    'Put the group with the other fields of a form in a `VdStack` inside a `<form novalidate>`, with the `VdButton` that submits it last.',
    'Other attributes, such as `id` and `aria-describedby`, go to the `<fieldset>`.',
  ],
  replaces: [{ element: 'input', where: [{ attribute: 'type', values: ['radio'] }] }],
  props: {
    options:
      'Every `value` has to be different from the others. Put what tells the options apart beyond the name, such as a price, in `description`.',
    description: 'For help that applies to the whole choice. The error does not go here.',
    error: 'The message is read out when it appears and when it changes, so set it on submit, not while the user moves between the options.',
    required:
      'It marks the group and tells assistive technology. It does not stop a submit: check that the model is not `undefined` in the submit handler and set `error`.',
    requiredText:
      'The defaults of `requiredText` ("må velges") and `errorPrefix` ("Feil") are Norwegian. Replace both on a page in another language.',
    direction: 'Keep `vertical` unless there are two or three options with short labels and no descriptions.',
    name: 'Set it when the form is posted by the browser. A form that is handled in script reads the model and can leave it out.',
  },
  events: {
    blur: 'It says that the user has left the group. Validate on submit by default, not here: an error that appears on blur moves the layout under a pointer on its way to the submit button.',
  },
  examples: [
    { file: 'basic', title: 'Basic', shows: 'Three options with one chosen from the start, bound with `v-model` and submitted under a `name`.' },
    {
      file: 'disabled-option',
      title: 'A disabled option',
      shows: 'Three delivery options with descriptions, one of them disabled with a description that says why.',
    },
    { file: 'horizontal', title: 'Horizontal', shows: 'Three options with short labels side by side, with `direction="horizontal"`.' },
    {
      file: 'long-text',
      title: 'Long text',
      shows: 'A legend, a description, labels and an error with long words, which wrap inside the group.',
    },
    {
      file: 'with-descriptions',
      title: 'With descriptions',
      shows: 'A required group with help text under the legend and a price under each option, with nothing chosen yet.',
    },
    {
      file: 'with-error',
      title: 'With an error',
      shows: 'A required group with nothing chosen and an error message that says what to do.',
    },
  ],
} satisfies ComponentMeta<VdRadioGroupProps>
