// The contrast ratio of WCAG 2.2, from its definitions of "relative luminance" and "contrast
// ratio": https://www.w3.org/TR/WCAG22/#dfn-relative-luminance and #dfn-contrast-ratio.

const HEX_COLOUR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i

/** The red, green and blue channels of an opaque CSS hex colour, each from 0 to 255. */
function channels(colour: string): [number, number, number] {
  if (!HEX_COLOUR.test(colour))
    throw new Error(`"${colour}" is not an opaque hex colour such as #1f5a3b, so it has no contrast ratio.`)
  const digits = colour.slice(1)
  const long = digits.length === 3 ? [...digits].map(digit => digit + digit).join('') : digits
  const channel = (start: number) => Number.parseInt(long.slice(start, start + 2), 16)
  return [channel(0), channel(2), channel(4)]
}

/** One sRGB channel made linear, as the definition of relative luminance prescribes. */
function linear(channel: number): number {
  const srgb = channel / 255
  return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4
}

function relativeLuminance(colour: string): number {
  const [red, green, blue] = channels(colour)
  return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue)
}

/**
 * The WCAG contrast ratio of two opaque CSS hex colours, from 1 (the same luminance) to 21 (black
 * and white). The order of the two colours does not matter.
 */
export function contrastRatio(a: string, b: string): number {
  const luminanceA = relativeLuminance(a)
  const luminanceB = relativeLuminance(b)
  const lighter = Math.max(luminanceA, luminanceB)
  const darker = Math.min(luminanceA, luminanceB)
  return (lighter + 0.05) / (darker + 0.05)
}
