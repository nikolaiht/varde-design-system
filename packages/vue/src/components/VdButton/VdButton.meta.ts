import type { ComponentMeta } from '../../internal/meta'
import type { VdButtonProps } from './VdButton.vue'

export default {
  purpose: 'A button, or a link that looks like one.',
  useWhen: [
    'The one main action of a view, such as sending an insurance claim or saving a form: `variant="primary"`.',
    'An action beside the main one, such as cancelling or going back: `variant="secondary"` or `variant="ghost"`.',
    'An action that ends or deletes something, such as deleting a voicemail greeting: `variant="danger"`.',
    'A link to another page that should look like an action: set `href`.',
  ],
  avoidWhen: [
    {
      situation: 'Going to another page from a click handler.',
      instead: 'VdButton with `href`: navigation is `href` on the button, not a click handler that changes the route.',
    },
    { situation: 'A link inside a sentence.', instead: 'structural HTML with tokens: an `<a>` in the text.' },
    { situation: 'A setting that is on or off and takes effect at once.', instead: 'VdSwitch' },
    { situation: 'Choosing one of several options.', instead: 'VdRadioGroup' },
    { situation: 'A whole summary that leads to a page of its own.', instead: 'VdCard with `href`' },
  ],
  accessibility: [
    'Write a label that says what the button does ("Send skademeldingen"), not "OK" or "Klikk her".',
    'If the label is not text, give the button a name with `aria-label`.',
    'Set `loadingLabel` to what is under way ("Sender") when the default, "Laster", does not say it, or when the page is not in Norwegian.',
  ],
  composition: [
    'Put buttons that belong together in a `VdStack` with `direction="horizontal"` and `wrap`, so the row breaks where it is too narrow for them.',
    'The button that submits a form is a VdButton with `type="submit"` inside the `<form>`.',
    'The actions of a `VdDialog` and of a `VdAlert` are VdButtons in the `actions` slot.',
  ],
  replaces: [{ element: 'button' }],
  props: {
    variant: 'Use `primary` once in a view. `danger` is for an action that ends or deletes something.',
    disabled: 'A disabled button stays focusable, so say why it is disabled in text near it.',
    loading:
      'Set it when the click starts a request and clear it when the request ends. A loading button does nothing when it is clicked, so the handler needs no guard of its own against a second click.',
  },
  events: {
    click: 'A button with `type="submit"` needs no click handler: handle `submit` on the form.',
  },
  examples: [
    { file: 'as-link', title: 'As a link', shows: 'Two buttons with `href`, which are rendered as links.' },
    {
      file: 'disabled',
      title: 'Disabled',
      shows: 'Disabled buttons, and a disabled link, which keep their place in the tab order.',
    },
    { file: 'loading', title: 'Loading', shows: 'Buttons with an action under way, one with a `loadingLabel` of its own.' },
    { file: 'long-text', title: 'Long text', shows: 'Labels that are longer than the row, which wrap inside the button.' },
    { file: 'sizes', title: 'Sizes', shows: 'The two sizes, `m` and `l`, side by side.' },
    { file: 'variants', title: 'Variants', shows: 'The four variants: primary, secondary, ghost and danger.' },
  ],
} satisfies ComponentMeta<VdButtonProps>
