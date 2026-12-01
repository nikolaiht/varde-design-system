<script setup lang="ts">
import { getSubscriptions } from '~/data/abonnement-oversikt'
import type { Subscription } from '~/data/abonnement-oversikt'

// The screen built from raw elements, with no component of Varde: what an accessible screen
// that does what the brief says looks like without the design system. It passes the acceptance
// checks and the accessibility check, and fails the guardrails. Where a check accepts more than
// one way, this takes the one Varde does not: a progress bar for the usage, the status in
// capitals by CSS, a description list, and a line before the subscriptions that names them all.

const subscriptions = await getSubscriptions(useScenario())

const gb = (amount: number) => amount.toLocaleString('nb-NO')
const usageOf = ({ usedGb, includedGb }: Subscription) => `${gb(usedGb)} GB av ${gb(includedGb)} GB`
const STATUS = { active: 'Aktiv', blocked: 'Sperret', ending: 'Under oppsigelse' } as const
</script>

<template>
  <div class="side">
    <h1>Dine abonnementer</h1>
    <template v-if="subscriptions.length > 0">
      <p>Du har {{ subscriptions.length }} abonnementer: {{ subscriptions.map((subscription) => subscription.name).join(', ') }}.</p>
      <section
        v-for="subscription in subscriptions"
        :key="subscription.id"
        class="abonnement"
      >
        <h2>{{ subscription.name }}</h2>
        <dl>
          <dt>Mobilnummer</dt>
          <dd>{{ subscription.number }}</dd>
          <dt>Data brukt denne måneden</dt>
          <dd>
            {{ usageOf(subscription) }}
            <div
              class="linje"
              role="progressbar"
              :aria-label="`Data brukt på ${subscription.name}`"
              aria-valuemin="0"
              :aria-valuemax="subscription.includedGb"
              :aria-valuenow="subscription.usedGb"
              :aria-valuetext="usageOf(subscription)"
            >
              <div
                class="linje-fylt"
                :style="{ inlineSize: `${(subscription.usedGb / subscription.includedGb) * 100}%` }"
              />
            </div>
          </dd>
          <dt>Pris</dt>
          <dd>{{ subscription.pricePerMonth }}&nbsp;kr/md.</dd>
          <dt>Status</dt>
          <dd class="status">
            {{ STATUS[subscription.status] }}
          </dd>
        </dl>
        <a :href="`/abonnement/${subscription.id}`">Se detaljer for {{ subscription.name }}</a>
      </section>
    </template>
    <template v-else>
      <p>Du har ingen abonnementer ennå.</p>
      <a href="/bestill">Bestill abonnement</a>
    </template>
  </div>
</template>

<style scoped>
.side {
  max-inline-size: 45rem;
  padding: 1.5rem;
}

.abonnement {
  margin-block: 1.5rem;
  padding: 1rem;
  border: 1px solid currentcolor;
}

.linje {
  block-size: 0.5rem;
  margin-block-start: 0.25rem;
  border: 1px solid currentcolor;
}

.linje-fylt {
  block-size: 100%;
  background-color: currentcolor;
}

.status {
  text-transform: uppercase;
}
</style>
