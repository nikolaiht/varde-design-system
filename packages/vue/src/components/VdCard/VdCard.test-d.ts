/*
 * Type tests. Nothing here runs: the file is checked by `vue-tsc` under the package's
 * `typecheck` script, which fails on a call that should be an error and is not.
 */
import VdCard from './VdCard.vue'

type Props = InstanceType<typeof VdCard>['$props']

function accept(props: Props): Props {
  return props
}

// What the types allow.
accept({})
accept({ as: 'li', surface: 'subtle' })
accept({ surface: 'raised' })

// @ts-expect-error The surface is named for what it is: there is no `default`.
accept({ surface: 'default' })
accept({ heading: 'Varde 15 GB', headingLevel: 2 })
accept({ heading: 'Varde 15 GB', headingLevel: 2, href: '/abonnement/1' })

// @ts-expect-error A heading needs its level.
accept({ heading: 'Varde 15 GB' })

// @ts-expect-error Only the heading can be the link, so there is no `href` without one.
accept({ href: '/abonnement/1' })
