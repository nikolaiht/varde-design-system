// The colours CSS has names for, and how far apart two colours look.

/** The red, green and blue of a colour in sRGB, each from 0 to 255. */
export type Rgb = [number, number, number]

/**
 * The named colours of CSS Color Module Level 4 (https://www.w3.org/TR/css-color-4/#named-colors),
 * in lower case. The list is the one `colorjs.io` 0.5.2 takes from the table of the specification
 * (`src/keywords.js`). `transparent` and `currentColor` are not among them.
 */
export const NAMED_COLOURS: Readonly<Record<string, Rgb>> = {
  aliceblue: [240, 248, 255],
  antiquewhite: [250, 235, 215],
  aqua: [0, 255, 255],
  aquamarine: [127, 255, 212],
  azure: [240, 255, 255],
  beige: [245, 245, 220],
  bisque: [255, 228, 196],
  black: [0, 0, 0],
  blanchedalmond: [255, 235, 205],
  blue: [0, 0, 255],
  blueviolet: [138, 43, 226],
  brown: [165, 42, 42],
  burlywood: [222, 184, 135],
  cadetblue: [95, 158, 160],
  chartreuse: [127, 255, 0],
  chocolate: [210, 105, 30],
  coral: [255, 127, 80],
  cornflowerblue: [100, 149, 237],
  cornsilk: [255, 248, 220],
  crimson: [220, 20, 60],
  cyan: [0, 255, 255],
  darkblue: [0, 0, 139],
  darkcyan: [0, 139, 139],
  darkgoldenrod: [184, 134, 11],
  darkgray: [169, 169, 169],
  darkgreen: [0, 100, 0],
  darkgrey: [169, 169, 169],
  darkkhaki: [189, 183, 107],
  darkmagenta: [139, 0, 139],
  darkolivegreen: [85, 107, 47],
  darkorange: [255, 140, 0],
  darkorchid: [153, 50, 204],
  darkred: [139, 0, 0],
  darksalmon: [233, 150, 122],
  darkseagreen: [143, 188, 143],
  darkslateblue: [72, 61, 139],
  darkslategray: [47, 79, 79],
  darkslategrey: [47, 79, 79],
  darkturquoise: [0, 206, 209],
  darkviolet: [148, 0, 211],
  deeppink: [255, 20, 147],
  deepskyblue: [0, 191, 255],
  dimgray: [105, 105, 105],
  dimgrey: [105, 105, 105],
  dodgerblue: [30, 144, 255],
  firebrick: [178, 34, 34],
  floralwhite: [255, 250, 240],
  forestgreen: [34, 139, 34],
  fuchsia: [255, 0, 255],
  gainsboro: [220, 220, 220],
  ghostwhite: [248, 248, 255],
  gold: [255, 215, 0],
  goldenrod: [218, 165, 32],
  gray: [128, 128, 128],
  green: [0, 128, 0],
  greenyellow: [173, 255, 47],
  grey: [128, 128, 128],
  honeydew: [240, 255, 240],
  hotpink: [255, 105, 180],
  indianred: [205, 92, 92],
  indigo: [75, 0, 130],
  ivory: [255, 255, 240],
  khaki: [240, 230, 140],
  lavender: [230, 230, 250],
  lavenderblush: [255, 240, 245],
  lawngreen: [124, 252, 0],
  lemonchiffon: [255, 250, 205],
  lightblue: [173, 216, 230],
  lightcoral: [240, 128, 128],
  lightcyan: [224, 255, 255],
  lightgoldenrodyellow: [250, 250, 210],
  lightgray: [211, 211, 211],
  lightgreen: [144, 238, 144],
  lightgrey: [211, 211, 211],
  lightpink: [255, 182, 193],
  lightsalmon: [255, 160, 122],
  lightseagreen: [32, 178, 170],
  lightskyblue: [135, 206, 250],
  lightslategray: [119, 136, 153],
  lightslategrey: [119, 136, 153],
  lightsteelblue: [176, 196, 222],
  lightyellow: [255, 255, 224],
  lime: [0, 255, 0],
  limegreen: [50, 205, 50],
  linen: [250, 240, 230],
  magenta: [255, 0, 255],
  maroon: [128, 0, 0],
  mediumaquamarine: [102, 205, 170],
  mediumblue: [0, 0, 205],
  mediumorchid: [186, 85, 211],
  mediumpurple: [147, 112, 219],
  mediumseagreen: [60, 179, 113],
  mediumslateblue: [123, 104, 238],
  mediumspringgreen: [0, 250, 154],
  mediumturquoise: [72, 209, 204],
  mediumvioletred: [199, 21, 133],
  midnightblue: [25, 25, 112],
  mintcream: [245, 255, 250],
  mistyrose: [255, 228, 225],
  moccasin: [255, 228, 181],
  navajowhite: [255, 222, 173],
  navy: [0, 0, 128],
  oldlace: [253, 245, 230],
  olive: [128, 128, 0],
  olivedrab: [107, 142, 35],
  orange: [255, 165, 0],
  orangered: [255, 69, 0],
  orchid: [218, 112, 214],
  palegoldenrod: [238, 232, 170],
  palegreen: [152, 251, 152],
  paleturquoise: [175, 238, 238],
  palevioletred: [219, 112, 147],
  papayawhip: [255, 239, 213],
  peachpuff: [255, 218, 185],
  peru: [205, 133, 63],
  pink: [255, 192, 203],
  plum: [221, 160, 221],
  powderblue: [176, 224, 230],
  purple: [128, 0, 128],
  rebeccapurple: [102, 51, 153],
  red: [255, 0, 0],
  rosybrown: [188, 143, 143],
  royalblue: [65, 105, 225],
  saddlebrown: [139, 69, 19],
  salmon: [250, 128, 114],
  sandybrown: [244, 164, 96],
  seagreen: [46, 139, 87],
  seashell: [255, 245, 238],
  sienna: [160, 82, 45],
  silver: [192, 192, 192],
  skyblue: [135, 206, 235],
  slateblue: [106, 90, 205],
  slategray: [112, 128, 144],
  slategrey: [112, 128, 144],
  snow: [255, 250, 250],
  springgreen: [0, 255, 127],
  steelblue: [70, 130, 180],
  tan: [210, 180, 140],
  teal: [0, 128, 128],
  thistle: [216, 191, 216],
  tomato: [255, 99, 71],
  turquoise: [64, 224, 208],
  violet: [238, 130, 238],
  wheat: [245, 222, 179],
  white: [255, 255, 255],
  whitesmoke: [245, 245, 245],
  yellow: [255, 255, 0],
  yellowgreen: [154, 205, 50],
}

/**
 * The system colours of CSS Color Module Level 4 (`<system-color>`), in lower case, as `csstype`
 * 3.2.4 lists them in its `SystemColor`. The deprecated ones (`DeprecatedSystemColor`: `Background`,
 * `Menu`, `Window` and twenty more) are left out, because several are also ordinary words of other
 * properties: `transition: background 1s` is not a colour.
 */
export const SYSTEM_COLOURS: ReadonlySet<string> = new Set(
  [
    'AccentColor',
    'AccentColorText',
    'ActiveText',
    'ButtonBorder',
    'ButtonFace',
    'ButtonText',
    'Canvas',
    'CanvasText',
    'Field',
    'FieldText',
    'GrayText',
    'Highlight',
    'HighlightText',
    'LinkText',
    'Mark',
    'MarkText',
    'SelectedItem',
    'SelectedItemText',
    'VisitedText',
  ].map((name) => name.toLowerCase()),
)

const HEX = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i

/** Whether a word is a hex colour: `#` and three, four, six or eight hex digits. */
export function isHexColour(word: string): boolean {
  return HEX.test(word)
}

/** A colour as it is compared: its red, green and blue, and how opaque it is, from 0 to 1. */
export interface Colour {
  rgb: Rgb
  alpha: number
}

function fromHex(hex: string): Colour {
  const digits = hex.slice(1)
  // Three or four digits are one for each channel, six or eight are two. A fourth channel is alpha.
  const wide = digits.length > 4
  const channel = (index: number) =>
    wide ? Number.parseInt(digits.slice(index * 2, index * 2 + 2), 16) : Number.parseInt((digits[index] ?? '0').repeat(2), 16)
  const hasAlpha = digits.length === 4 || digits.length === 8
  return { rgb: [channel(0), channel(1), channel(2)], alpha: hasAlpha ? channel(3) / 255 : 1 }
}

const NUMBER = /^[+-]?(?:\d+\.?\d*|\.\d+)$/

/** What is written for a channel, as its number and the unit it has, when the unit is one the channel may have. */
function channelOf(part: string, units: RegExp | undefined): { number: number; unit: string } | undefined {
  const unit = /[a-z%]*$/i.exec(part)?.[0] ?? ''
  const number = part.slice(0, part.length - unit.length)
  return NUMBER.test(number) && units?.test(unit) ? { number: Number(number), unit: unit.toLowerCase() } : undefined
}

const NUMBER_OR_PERCENTAGE = /^%?$/
const DEGREES = /^(?:deg)?$/i

/**
 * The arguments of `rgb()` or `hsl()`: the three channels, when each is a number with the unit it
 * may have, and the alpha, which is 1 when none is written. The alpha is after a slash, or is a
 * fourth argument where the arguments are separated by commas.
 */
function argumentsOf(inside: string, units: RegExp[]): { channels: { number: number; unit: string }[]; alpha: number } | undefined {
  const commas = inside.includes(',')
  const [colour = '', afterSlash, ...more] = inside.split('/')
  const parts = colour.trim().split(/\s*,\s*|\s+/)
  const writtenAlpha = commas ? parts[3] : afterSlash?.trim()
  if (more.length > 0 || parts.length !== (commas && parts.length === 4 ? 4 : 3) || (commas && afterSlash !== undefined)) return undefined
  const channels: { number: number; unit: string }[] = []
  for (const [index, part] of parts.slice(0, 3).entries()) {
    const channel = channelOf(part, units[index])
    if (!channel) return undefined
    channels.push(channel)
  }
  if (writtenAlpha === undefined) return { channels, alpha: 1 }
  const alpha = channelOf(writtenAlpha, NUMBER_OR_PERCENTAGE)
  if (!alpha) return undefined
  return { channels, alpha: Math.min(1, Math.max(0, alpha.unit === '%' ? alpha.number / 100 : alpha.number)) }
}

function fromRgb(inside: string): Colour | undefined {
  const written = argumentsOf(inside, [NUMBER_OR_PERCENTAGE, NUMBER_OR_PERCENTAGE, NUMBER_OR_PERCENTAGE])
  if (!written) return undefined
  const [red, green, blue] = written.channels.map(({ number, unit }) => Math.min(255, Math.max(0, unit === '%' ? number * 2.55 : number)))
  return { rgb: [red ?? 0, green ?? 0, blue ?? 0], alpha: written.alpha }
}

function fromHsl(inside: string): Colour | undefined {
  const written = argumentsOf(inside, [DEGREES, NUMBER_OR_PERCENTAGE, NUMBER_OR_PERCENTAGE])
  if (!written) return undefined
  const { channels } = written
  const hue = (((channels[0]?.number ?? 0) % 360) + 360) % 360
  const saturation = Math.min(100, Math.max(0, channels[1]?.number ?? 0)) / 100
  const lightness = Math.min(100, Math.max(0, channels[2]?.number ?? 0)) / 100
  // HSL to sRGB as `colorjs.io` 0.5.2 does it (`src/spaces/hsl.js`, `toBase`).
  const channel = (n: number) => {
    const k = (n + hue / 30) % 12
    const a = saturation * Math.min(lightness, 1 - lightness)
    return 255 * (lightness - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))
  }
  return { rgb: [channel(0), channel(8), channel(4)], alpha: written.alpha }
}

/**
 * The sRGB colour and the alpha of a CSS colour written as hex, `rgb()`, `rgba()`, `hsl()`,
 * `hsla()` or a name. `undefined` for anything else, and for a function with something in it that
 * is not a number, such as `var()` or `from`.
 */
export function parseColour(value: string): Colour | undefined {
  const written = value.trim().toLowerCase()
  if (isHexColour(written)) return fromHex(written)
  const named = Object.hasOwn(NAMED_COLOURS, written) ? NAMED_COLOURS[written] : undefined
  if (named) return { rgb: named, alpha: 1 }
  const call = /^(rgba?|hsla?)\((.*)\)$/s.exec(written)
  if (!call) return undefined
  return call[1]?.startsWith('rgb') ? fromRgb(call[2] ?? '') : fromHsl(call[2] ?? '')
}

type Matrix = [Rgb, Rgb, Rgb]

// The matrices are those of `colorjs.io` 0.5.2: `toXYZ_M` of `src/spaces/srgb-linear.js`, and
// `XYZtoLMS_M` and `LMStoLab_M` of `src/spaces/oklab.js`.
const LINEAR_SRGB_TO_XYZ: Matrix = [
  [0.41239079926595934, 0.357584339383878, 0.1804807884018343],
  [0.21263900587151027, 0.715168678767756, 0.07219231536073371],
  [0.01933081871559182, 0.11919477979462598, 0.9505321522496607],
]
const XYZ_TO_LMS: Matrix = [
  [0.819022437996703, 0.3619062600528904, -0.1288737815209879],
  [0.0329836539323885, 0.9292868615863434, 0.0361446663506424],
  [0.0481771893596242, 0.2642395317527308, 0.6335478284694309],
]
const LMS_TO_OKLAB: Matrix = [
  [0.210454268309314, 0.7936177747023054, -0.0040720430116193],
  [1.9779985324311684, -2.42859224204858, 0.450593709617411],
  [0.0259040424655478, 0.7827717124575296, -0.8086757549230774],
]

function multiply(matrix: Matrix, [x, y, z]: Rgb): Rgb {
  return matrix.map(([a, b, c]) => a * x + b * y + c * z) as Rgb
}

/** One sRGB channel made linear, by the transfer function of sRGB. */
function linear(channel: number): number {
  const srgb = channel / 255
  return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4
}

/**
 * A colour in Oklab: lightness, and two axes of hue and strength. Two colours are about as far
 * apart to the eye as they are in this space, which they are not in sRGB.
 */
export function oklab(colour: Rgb): Rgb {
  const lms = multiply(XYZ_TO_LMS, multiply(LINEAR_SRGB_TO_XYZ, colour.map(linear) as Rgb))
  return multiply(LMS_TO_OKLAB, lms.map(Math.cbrt) as Rgb)
}
