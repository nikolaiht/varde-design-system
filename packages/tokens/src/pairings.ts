import type { TokenName } from './index.ts'

/**
 * A foreground colour and a background colour that the system promises can be used together.
 * `min` is the contrast ratio the pair must reach in both themes: 4.5 for text (WCAG 2.2 Success
 * Criterion 1.4.3 Contrast (Minimum)) and 3 for what is not text (Success Criterion 1.4.11
 * Non-text Contrast).
 */
export interface Pairing {
  foreground: TokenName
  background: TokenName
  min: 4.5 | 3
  why: string
}

/** Every one of the foregrounds on every one of the backgrounds, for the same reason. */
function on(
  min: Pairing['min'],
  foregrounds: readonly TokenName[],
  backgrounds: readonly TokenName[],
  why: string,
): Pairing[] {
  return foregrounds.flatMap(foreground =>
    backgrounds.map(background => ({ foreground, background, min, why })),
  )
}

const page = ['color-surface-default', 'color-surface-raised'] as const
const neutral = [...page, 'color-surface-subtle'] as const
const tones = [
  'color-surface-info-subtle',
  'color-surface-success-subtle',
  'color-surface-warning-subtle',
  'color-surface-danger-subtle',
] as const

/** The pairs of colour tokens that are held to WCAG AA contrast in both themes. */
export const pairings: readonly Pairing[] = [
  // Text, at 4.5.
  ...on(4.5, ['color-text-default', 'color-text-subtle'], neutral,
    'Body text and secondary text are read on the page, on cards and on subtle regions.'),
  ...on(4.5, ['color-text-default'], tones,
    'The text of a message is body text on the surface of its tone.'),
  ...on(4.5, ['color-text-action'], neutral,
    'Links and unfilled buttons are read on the page, on cards and on subtle regions.'),
  ...on(4.5, ['color-text-action'], tones,
    'A link or an unfilled button among the actions of a message is read on the surface of its tone.'),
  ...on(4.5, ['color-text-on-action'],
    ['color-surface-action', 'color-surface-action-hover', 'color-surface-action-active'],
    'The label of a primary button stays readable at rest, under the pointer and while pressed.'),
  ...on(4.5, ['color-text-on-danger'], ['color-surface-danger', 'color-surface-danger-hover'],
    'The label of a destructive button stays readable at rest and under the pointer.'),
  ...on(4.5, ['color-text-danger'], [...neutral, 'color-surface-danger-subtle'],
    'Error text is read under a field on the page, a card or a subtle region, and inside a danger message.'),
  ...on(4.5, ['color-text-success'], [...neutral, 'color-surface-success-subtle'],
    'Confirming text is read on the page, a card or a subtle region, and inside a success message.'),
  ...on(4.5, ['color-text-warning'], [...neutral, 'color-surface-warning-subtle'],
    'Warning text is read on the page, a card or a subtle region, and inside a warning message.'),

  // What is not text, at 3.
  ...on(3, ['color-border-strong'], neutral,
    'The outline is the only thing that shows where a form control is.'),
  ...on(3, ['color-border-action'], neutral,
    'The outline is what shows a secondary button, and which control is selected.'),
  ...on(3, ['color-border-focus'], neutral,
    'The focus ring must be seen on whatever surface the focused element sits on.'),
  ...on(3, ['color-border-action'], tones,
    'The outline of a secondary button among the actions of a message is seen on the surface of its tone.'),
  ...on(3, ['color-border-danger'], neutral,
    'The outline is what marks a form control with an error, on the page, a card or a subtle region.'),
  ...on(3, ['color-border-danger'], ['color-surface-danger-subtle'],
    'The outline of a danger message is seen against the surface it encloses.'),
  ...on(3, ['color-border-info'], ['color-surface-info-subtle'],
    'The outline of an informational message is seen against the surface it encloses.'),
  ...on(3, ['color-border-success'], ['color-surface-success-subtle'],
    'The outline of a success message is seen against the surface it encloses.'),
  ...on(3, ['color-border-warning'], ['color-surface-warning-subtle'],
    'The outline of a warning message is seen against the surface it encloses.'),
  ...on(3, ['color-fill-neutral', 'color-fill-warning', 'color-fill-danger'], ['color-fill-track'],
    'The filled part of a meter is told from the empty part, which is how its value is read.'),
  ...on(3, ['color-surface-action', 'color-surface-danger'], page,
    'A filled button has no outline, so its fill is what shows where it is on the page or a card.'),
]
