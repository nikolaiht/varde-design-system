import type { Subscription } from '~/data/abonnement-oversikt'

const gigabytes = new Intl.NumberFormat('nb-NO', { maximumFractionDigits: 2 })
const kroner = new Intl.NumberFormat('nb-NO', { maximumFractionDigits: 0 })

/** «3,2 GB av 10 GB»: desimaltall med komma, hele tall uten desimaler. */
export function formatUsage(usedGb: number, includedGb: number): string {
  return `${gigabytes.format(usedGb)} GB av ${gigabytes.format(includedGb)} GB`
}

/** «349 kr/md.» */
export function formatPrice(pricePerMonth: number): string {
  return `${kroner.format(pricePerMonth)} kr/md.`
}

const STATUS_TEXT: Record<Subscription['status'], string> = {
  active: 'Aktiv',
  blocked: 'Sperret',
  ending: 'Under oppsigelse',
}

export function formatStatus(status: Subscription['status']): string {
  return STATUS_TEXT[status]
}
