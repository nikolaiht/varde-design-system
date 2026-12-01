import type { HTMLAttributes, StyleValue } from 'vue'

/**
 * What a caller passes to a component whose root is a wrapper around its control, split in two:
 * `class` and `style` place and size the component, so they belong on the root, and everything
 * else (an `id`, `aria-*` attributes, listeners) is meant for the control. The component turns
 * `inheritAttrs` off and binds each part itself.
 *
 * It is called while rendering, not kept in a computed value: the attributes object is not
 * reactive, and a change in it renders the component again.
 */
export function splitAttrs(attrs: Record<string, unknown>): {
  root: { class: HTMLAttributes['class']; style: StyleValue }
  control: Record<string, unknown>
} {
  const { class: className, style, ...control } = attrs
  return { root: { class: className as HTMLAttributes['class'], style: style as StyleValue }, control }
}
