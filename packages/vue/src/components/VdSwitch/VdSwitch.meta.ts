import type { ComponentMeta } from '../../internal/meta'
import type { VdSwitchProps } from './VdSwitch.vue'

export default {
  purpose: 'An on/off switch with a label.',
  useWhen: [
    'A setting that is on or off and takes effect the moment it is changed, such as use abroad or a hidden number.',
    'An extra service the user turns on or off, with what it costs in `description` ("29 kr i måneden").',
    'A setting the user is shown and cannot change now, such as one that is locked while the phone is reported stolen: set `disabled` and say why in `description`.',
  ],
  avoidWhen: [
    {
      situation: 'A yes or no in a form, which takes effect on submit.',
      instead: 'VdRadioGroup: a choice that takes effect on submit is a radio group, not a switch.',
    },
    { situation: 'Choosing one of several options.', instead: 'VdRadioGroup' },
    { situation: 'Something that is done once, such as asking to be called back.', instead: 'VdButton' },
    {
      situation: 'Agreeing to something, such as terms.',
      instead: 'structural HTML with tokens: an `<input type="checkbox">` with a `<label>`.',
    },
  ],
  accessibility: [
    'Write `label` as the name of the setting ("Bruk i utlandet"), not as what a click does ("Slå på"). It is the same text on and off.',
    'A disabled switch stays focusable, so say why it cannot be changed in `description`.',
    'The switch shows what the model holds. If saving the change fails, set the model back and say so in a `VdAlert` with `announce`.',
  ],
  composition: [
    'Bind the state with `v-model` and save it when it changes. There is no submit button for a switch.',
    'Put several switches in a `VdStack` with a small `gap`.',
    'To confirm a change first, open a `VdDialog` from `click`, as described under that event.',
    'Other attributes, such as `id`, go to the `<input>`. `class` and `style` go to the root.',
  ],
  replaces: [
    {
      element: 'input',
      where: [
        { attribute: 'type', values: ['checkbox'] },
        { attribute: 'role', values: ['switch'] },
      ],
    },
  ],
  props: {
    description: 'For what turning it on means, such as a price, or for why it is disabled.',
    name: 'Only for a switch inside a form the browser posts. It is sent when the switch is on and left out when it is off.',
  },
  events: {
    click:
      '`click` fires before `update:modelValue`. To ask for confirmation before a change takes effect, handle `click`, call `preventDefault()`, and set the model after the user confirms. With `preventDefault()` the switch stays as it was and `update:modelValue` is not emitted.',
  },
  examples: [
    { file: 'basic', title: 'Basic', shows: 'A switch with a label, bound with `v-model` and off from the start.' },
    {
      file: 'disabled',
      title: 'Disabled',
      shows: 'Two disabled switches, one off with a description that says why it cannot be changed, and one on.',
    },
    { file: 'with-description', title: 'With a description', shows: 'A switch that is on, with the price of the service under the label.' },
  ],
} satisfies ComponentMeta<VdSwitchProps>
