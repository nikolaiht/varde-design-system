import { tokens } from './generated.ts'

export { tokens }

/** The name of a semantic token, for example `color-text-default`. */
export type TokenName = (typeof tokens)[number]['name']

export type { SpaceSize, TokenEntry, TokenType } from './types.ts'

export { contrastRatio } from './contrast.ts'
export { pairings } from './pairings.ts'
export type { Pairing } from './pairings.ts'
