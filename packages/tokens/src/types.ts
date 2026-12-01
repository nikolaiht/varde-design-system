/** The kinds of value a token can hold, as named by the Design Tokens Community Group format. */
export type TokenType =
  | 'color'
  | 'dimension'
  | 'fontFamily'
  | 'fontWeight'
  | 'number'
  | 'duration'
  | 'cubicBezier'
  | 'shadow'

/** One semantic token, as written to `tokens.json` and exported as `tokens`. */
export interface TokenEntry {
  /** The token name without the prefix, for example `color-text-default`. */
  name: string
  /** The CSS custom property that carries the token, for example `--vd-color-text-default`. */
  cssVar: string
  type: TokenType
  /** What the token is for, in one sentence. */
  description: string
  /** The resolved CSS value in each theme. They are equal for a token the theme does not change. */
  value: { light: string; dark: string }
}

/** The sizes of the spacing scale: `space-m` is `m`. */
export type SpaceSize = '2xs' | 'xs' | 's' | 'm' | 'l' | 'xl' | '2xl' | '3xl'
