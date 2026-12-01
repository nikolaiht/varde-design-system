import type { ComponentMeta } from '../../internal/meta'
import type { VdTextFieldProps } from './VdTextField.vue'

export default {
  purpose: 'A single-line text input with a label.',
  useWhen: [
    'A short piece of text the user types: a name, an e-mail address, a phone number, a one-time code.',
    'A password or a search term: set `type`.',
  ],
  avoidWhen: [
    {
      situation: 'Showing a value the user cannot change, such as a customer number.',
      instead:
        'VdText: the value is plain text, not a disabled field, because a disabled input is skipped by Tab and left out of form submission.',
    },
    { situation: 'Choosing one of a few known options.', instead: 'VdRadioGroup' },
    { situation: 'A setting that is on or off.', instead: 'VdSwitch' },
    {
      situation: 'Text of several lines, such as a message.',
      instead: 'structural HTML with tokens: a `<textarea>` with a `<label>`.',
    },
    {
      situation: 'A date or a file.',
      instead: 'structural HTML with tokens: an `<input>` of that type with a `<label>`.',
    },
  ],
  accessibility: [
    'With `type` `email` or `url`, the form sets `novalidate`, and errors are passed through `error`.',
    'After a failed submit, move focus to the first invalid field with its exposed `focus()`.',
    'Write `label` as the name of what to type ("E-post"). A placeholder is not a label.',
    'Write `error` as what to do about it ("Skriv hele adressen, med .no eller .com til slutt."), and clear it when the value is valid.',
    'Set `autocomplete` on a field for something the browser knows about the user, such as `name`, `email` or `tel`.',
  ],
  composition: [
    'Put the fields of a form in a `VdStack` inside a `<form novalidate>`, with the `VdButton` that submits it last.',
    'Bind the value with `v-model`.',
    'Other attributes, such as `inputmode`, `maxlength` and `id`, go to the `<input>`. `class` and `style` go to the root.',
  ],
  replaces: [
    {
      element: 'input',
      where: [{ attribute: 'type', values: ['text', 'email', 'tel', 'password', 'search', 'url'], orMissing: true }],
    },
  ],
  props: {
    description: 'For help that always applies, such as the format that is expected. The error does not go here.',
    error:
      'The message is read out when it appears and when it changes, so set it on submit, not on every keystroke.',
    type: 'For digits that are not an amount, such as a one-time code or a customer number, keep `text` and pass `inputmode="numeric"`.',
    requiredText:
      'The defaults of `requiredText` ("må fylles ut") and `errorPrefix` ("Feil") are Norwegian. Replace both on a page in another language.',
    required:
      'It marks the field and tells assistive technology. It does not stop a submit: check the value in the submit handler and set `error`.',
  },
  examples: [
    { file: 'basic', title: 'Basic', shows: 'A field with a label, a name and an `autocomplete` hint, bound with `v-model`.' },
    { file: 'disabled', title: 'Disabled', shows: 'A field that cannot be filled in until another choice is made, with a description that says so.' },
    { file: 'long-text', title: 'Long text', shows: 'A label, a description and an error with long words, which wrap inside the field.' },
    { file: 'required', title: 'Required', shows: 'A required field for digits, with `inputmode` and `maxlength` passed to the input.' },
    { file: 'with-description', title: 'With a description', shows: 'An e-mail field with help text between the label and the input.' },
    { file: 'with-error', title: 'With an error', shows: 'A required e-mail field with an error message that says how to correct the value.' },
  ],
} satisfies ComponentMeta<VdTextFieldProps>
