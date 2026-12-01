import type { Subscription } from '~/data/abonnement-oversikt'

const gigabytes = new Intl.NumberFormat('nb-NO', { maximumFractionDigits: 2 })
const kroner = new Intl.NumberFormat('nb-NO', { maximumFractionDigits: 0 })

/** «3,2 GB av 10 GB» */
export function formatUsage(usedGb: number, includedGb: number): string {
  return `${gigabytes.format(usedGb)} GB av ${gigabytes.format(includedGb)} GB`
}

/** «349 kr/md.» */
export function formatPrice(pricePerMonth: number): string {
  return `${kroner.format(pricePerMonth)} kr/md.`
}

export const STATUS_TEXT: Record<Subscription['status'], string> = {
  active: 'Aktiv',
  blocked: 'Sperret',
  ending: 'Under oppsigelse',
}

export const STATUS_TONE: Record<Subscription['status'], 'success' | 'danger' | 'warning'> = {
  active: 'success',
  blocked: 'danger',
  ending: 'warning',
}
