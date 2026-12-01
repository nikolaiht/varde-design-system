const gbFormat = new Intl.NumberFormat('nb-NO', { maximumFractionDigits: 2, useGrouping: false })

/** A number of gigabytes as Norwegian text: `45,5`, and a whole number with no decimals: `50`. */
export function formatGb(value: number): string {
  return gbFormat.format(value)
}

/** Eight digits as a mobile number is written: `98765432` becomes `987 65 432`. */
export function formatNumber(digits: string): string {
  return `${digits.slice(0, 3)} ${digits.slice(3, 5)} ${digits.slice(5)}`
}

/** How many members a family can have, the customer included. */
export const MAX_MEMBERS = 5
