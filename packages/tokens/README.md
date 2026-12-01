# @varde/tokens

The design tokens of Varde, a small design system: every colour, space, size and type value the system uses, as CSS custom properties, in a light and a dark theme. The package also holds a base stylesheet for plain HTML, with the typeface it uses.

Use a token wherever a colour, a space or a type size is needed. A hard-coded value does not change with the theme.

## Installation

```sh
pnpm add @varde/tokens
```

Load the two stylesheets once, in this order, where the application starts:

```ts
import '@varde/tokens/tokens.css'
import '@varde/tokens/base.css'
```

- `tokens.css` defines the custom properties. Nothing else: it styles no element.
- `base.css` styles the page and plain HTML with them: the background, the text colour and the typeface of `body`, links, lists, tables, and the focus ring of anything that takes keyboard focus. It also loads the typeface, Atkinson Hyperlegible Next, from font files that ship with the package. Load it after `tokens.css`.

An application that uses `@varde/vue` as a Nuxt module does not load them itself: the module does.

## Usage

Every token is a custom property whose name starts with `--vd-`:

```css
.invoice {
  padding: var(--vd-space-l);
  border: var(--vd-border-width-default) solid var(--vd-color-border-default);
  border-radius: var(--vd-radius-m);
  background-color: var(--vd-color-surface-raised);
  color: var(--vd-color-text-default);
}
```

## Themes

There are two themes, light and dark. Which one is used is decided in this order:

1. `data-theme="dark"` on the root element forces the dark theme, and `data-theme="light"` forces the light one, whatever the system asks for.
2. Without `data-theme`, the theme follows the system: dark when `prefers-color-scheme` is `dark`, and light otherwise.

```html
<html lang="nb" data-theme="dark">
```

Only the colours and the shadow change with the theme. Spaces, sizes and type are the same in both. `base.css` sets `color-scheme` to match, so scrollbars and native controls follow the theme too.

## Naming

A token is named for what it is used for, not for how it looks: `--vd-color-text-danger`, not a red. The name is built from left to right, from the general to the specific:

```
--vd-<category>-<role>-<variant>
```

| Category | Tokens | What they hold |
| --- | --- | --- |
| `color` | `color-text-*`, `color-surface-*`, `color-border-*`, `color-fill-*`, `color-overlay-*` | Colours, grouped by where they go: text, backgrounds, borders, the track and the filled part of a meter, and the layer behind a dialog. |
| `space` | `space-2xs` to `space-3xl` | Gaps and padding. |
| `radius` | `radius-s` to `radius-full` | Corner rounding. |
| `font-family`, `font-size`, `font-weight`, `line-height` | `font-size-s` to `font-size-3xl`, and so on | Type. |
| `size` | `size-target-min`, `size-control`, `size-content-max` | Fixed widths and heights. |
| `border-width`, `focus-ring` | `border-width-default`, `focus-ring-width`, and so on | The thickness of lines and of the focus ring. |
| `duration`, `easing`, `shadow` | `duration-fast`, `easing-standard`, `shadow-raised` | Motion and elevation. |

In a colour name, the role says what the colour means: `action` for what can be clicked, `danger`, `warning`, `success` and `info` for the tone of a message, `subtle` for a quieter version, and `on-action` or `on-danger` for text that sits on a surface of that colour. Sizes run from `2xs` to `3xl`, with `m` as the default.

## Tokens

Each token, with its value in the light theme and in the dark, and what it is for.

<!-- tokens:start -->
| Custom property | Light | Dark | What it is for |
| --- | --- | --- | --- |
| `--vd-color-text-default` | `#23211c` | `#f8f7f3` | Body text and headings on any neutral or subtle surface. |
| `--vd-color-text-subtle` | `#676257` | `#cdc9bd` | Secondary text such as descriptions, hints and metadata. |
| `--vd-color-text-action` | `#1f5a3b` | `#8fc49c` | Text of links and of buttons that have no filled background. |
| `--vd-color-text-on-action` | `#ffffff` | `#161511` | Text and icons on the action surface, such as a primary button label. |
| `--vd-color-text-on-danger` | `#ffffff` | `#161511` | Text and icons on the danger surface, such as a destructive button label. |
| `--vd-color-text-danger` | `#8f2620` | `#e58f86` | Error messages and text that warns of a destructive outcome. |
| `--vd-color-text-success` | `#43720d` | `#97ce6d` | Text that confirms something went well. |
| `--vd-color-text-warning` | `#5a3d08` | `#ecb840` | Text that asks for attention before something goes wrong. |
| `--vd-color-surface-default` | `#f8f7f3` | `#161511` | The page background. |
| `--vd-color-surface-raised` | `#ffffff` | `#23211c` | Background of content that sits above the page, such as cards, dialogs and inputs. |
| `--vd-color-surface-subtle` | `#efede7` | `#36332c` | Background that sets a region quietly apart, such as a hovered row or a secondary panel. |
| `--vd-color-surface-action` | `#1f5a3b` | `#5fa775` | Background of the primary action, such as a primary button or a switch that is on. |
| `--vd-color-surface-action-hover` | `#17452e` | `#8fc49c` | Background of the primary action while the pointer is over it. |
| `--vd-color-surface-action-active` | `#0f3021` | `#bcdcc2` | Background of the primary action while it is being pressed. |
| `--vd-color-surface-danger` | `#ad2f27` | `#d9695e` | Background of a destructive action, such as a button that cancels a subscription. |
| `--vd-color-surface-danger-hover` | `#8f2620` | `#e58f86` | Background of a destructive action while the pointer is over it. |
| `--vd-color-surface-info-subtle` | `#e1ded5` | `#423e36` | Background of a neutral, informational message. |
| `--vd-color-surface-success-subtle` | `#e9f6e1` | `#1c3108` | Background of a message that confirms something went well. |
| `--vd-color-surface-warning-subtle` | `#fbf1d9` | `#3d2a08` | Background of a message that asks for attention. |
| `--vd-color-surface-danger-subtle` | `#fbeae8` | `#4a1613` | Background of a message that reports an error or a destructive outcome. |
| `--vd-color-border-default` | `#cdc9bd` | `#4e4a41` | Decorative dividers and outlines of cards, where the border carries no meaning by itself. |
| `--vd-color-border-strong` | `#858073` | `#aaa598` | Outline of form controls, where the border is what makes the control visible. |
| `--vd-color-border-action` | `#1f5a3b` | `#5fa775` | Outline of a secondary action and of a selected control. |
| `--vd-color-border-danger` | `#ad2f27` | `#d9695e` | Outline of a control with an error and of a danger message. |
| `--vd-color-border-info` | `#676257` | `#aaa598` | Outline of a neutral, informational message. |
| `--vd-color-border-success` | `#43720d` | `#74af41` | Outline of a message that confirms something went well. |
| `--vd-color-border-warning` | `#96660a` | `#de9f1b` | Outline of a message that asks for attention. |
| `--vd-color-border-focus` | `#161511` | `#ffffff` | The focus ring drawn around whatever has keyboard focus. |
| `--vd-color-fill-track` | `#cdc9bd` | `#4e4a41` | The empty part of a meter or a switch, behind its fill. |
| `--vd-color-fill-neutral` | `#2b7049` | `#8fc49c` | The filled part of a meter whose value is within its normal range. |
| `--vd-color-fill-warning` | `#775008` | `#ecb840` | The filled part of a meter whose value has passed the warning threshold. |
| `--vd-color-fill-danger` | `#ad2f27` | `#e58f86` | The filled part of a meter whose value has passed the critical threshold. |
| `--vd-color-overlay-backdrop` | `rgba(22, 21, 17, 0.6)` | `rgba(22, 21, 17, 0.8)` | The dimmed layer between a modal dialog and the page behind it. |
| `--vd-space-2xs` | `0.125rem` | `0.125rem` | Hairline gap, such as between an icon and the edge it hugs. |
| `--vd-space-xs` | `0.25rem` | `0.25rem` | Gap between tightly related items, such as a label and its description. |
| `--vd-space-s` | `0.5rem` | `0.5rem` | Gap inside a control, such as between an icon and its text. |
| `--vd-space-m` | `1rem` | `1rem` | The default gap between sibling elements and the padding of a control. |
| `--vd-space-l` | `1.5rem` | `1.5rem` | Padding of a card or dialog and the gap between groups of fields. |
| `--vd-space-xl` | `2rem` | `2rem` | Gap between the sections of a page. |
| `--vd-space-2xl` | `3rem` | `3rem` | Gap between the major regions of a page. |
| `--vd-space-3xl` | `4rem` | `4rem` | The largest gap, for the space above and below a whole page. |
| `--vd-radius-s` | `0.25rem` | `0.25rem` | Corner rounding of small elements, such as a meter bar or a tag. |
| `--vd-radius-m` | `0.5rem` | `0.5rem` | Corner rounding of controls, such as buttons and inputs. |
| `--vd-radius-l` | `1rem` | `1rem` | Corner rounding of containers, such as cards and dialogs. |
| `--vd-radius-full` | `999px` | `999px` | Fully rounded ends, such as a switch track or a pill. |
| `--vd-font-family-base` | `'Atkinson Hyperlegible Next Variable', system-ui, sans-serif` | `'Atkinson Hyperlegible Next Variable', system-ui, sans-serif` | The typeface for all text in the interface. |
| `--vd-font-size-s` | `0.875rem` | `0.875rem` | Small text, such as descriptions, hints and metadata. |
| `--vd-font-size-m` | `1rem` | `1rem` | Body text and the text inside controls. |
| `--vd-font-size-l` | `1.125rem` | `1.125rem` | Lead paragraphs and the smallest heading. |
| `--vd-font-size-xl` | `1.5rem` | `1.5rem` | Headings of sections and cards. |
| `--vd-font-size-2xl` | `2rem` | `2rem` | Headings of pages. |
| `--vd-font-size-3xl` | `2.5rem` | `2.5rem` | The single most prominent heading or figure on a page. |
| `--vd-font-weight-regular` | `400` | `400` | Weight of body text. |
| `--vd-font-weight-medium` | `500` | `500` | Weight of labels and of text inside buttons. |
| `--vd-font-weight-bold` | `700` | `700` | Weight of headings and of text that must stand out. |
| `--vd-line-height-tight` | `1.2` | `1.2` | Line height of headings and other large text. |
| `--vd-line-height-base` | `1.5` | `1.5` | Line height of body text and of text inside controls. |
| `--vd-size-target-min` | `2.75rem` | `2.75rem` | The smallest width and height of anything that can be clicked or tapped. |
| `--vd-size-control` | `1.5rem` | `1.5rem` | Width and height of the drawn part of a radio button, a switch thumb or an icon. |
| `--vd-size-content-max` | `45rem` | `45rem` | The widest a column of text or a form may grow. |
| `--vd-border-width-default` | `1px` | `1px` | Thickness of dividers and of the outline of cards and controls. |
| `--vd-border-width-strong` | `2px` | `2px` | Thickness of an outline that marks a state, such as selected or invalid. |
| `--vd-focus-ring-width` | `3px` | `3px` | Thickness of the focus ring. |
| `--vd-focus-ring-offset` | `2px` | `2px` | Gap between an element and its focus ring. |
| `--vd-duration-fast` | `120ms` | `120ms` | Length of small state changes, such as hover, press and a switch toggling. |
| `--vd-easing-standard` | `cubic-bezier(0.2, 0, 0, 1)` | `cubic-bezier(0.2, 0, 0, 1)` | The easing curve of every transition in the interface. |
| `--vd-shadow-raised` | `0 0.25rem 0.75rem 0 rgba(22, 21, 17, 0.16)` | `0 0.25rem 0.75rem 0 rgba(22, 21, 17, 0.6)` | Shadow under content that floats above the page, such as a dialog. |
<!-- tokens:end -->

## In JavaScript

The same tokens are exported as a list, for a tool that needs to read them:

```ts
import { tokens } from '@varde/tokens'

tokens[0]
// { name: 'color-text-default', cssVar: '--vd-color-text-default', type: 'color', description: '…', value: { light: '#23211c', dark: '#f8f7f3' } }
```

`@varde/tokens/tokens.json` holds the same list as a file. The package also exports `pairings`, the pairs of foreground and background colours that are held to WCAG AA contrast in both themes, and `contrastRatio(a, b)`, which computes the WCAG contrast ratio of two hex colours.

## Licence

MIT. The typeface, Atkinson Hyperlegible Next, is distributed under the SIL Open Font License, Version 1.1. Its licence is in `dist/fonts/LICENSE`.
