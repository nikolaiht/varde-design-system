// A task's data, as small as it can be: what a workspace test copies in as `data/eksempel.ts`.
export interface Abonnement {
  navn: string
  prisPerMaaned: number
}

export const abonnement: Abonnement = { navn: 'Fri 10 GB', prisPerMaaned: 299 }
