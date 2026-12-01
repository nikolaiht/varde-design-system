<script setup lang="ts">
import { VdButton, VdCard, VdHeading, VdMeter, VdStack, VdText } from '@varde/vue'
import { getSubscriptions } from '~/data/abonnement-oversikt'
import type { Subscription } from '~/data/abonnement-oversikt'

const subscriptions = await getSubscriptions(useScenario())

/** A number of gigabytes the Norwegian way: a decimal comma, and no decimals on a whole number. */
const gb = (amount: number) => String(amount).replace('.', ',')

const usageOf = ({ usedGb, includedGb }: Subscription) => `${gb(usedGb)} GB av ${gb(includedGb)} GB`

/** The status in words, and the tone that goes with the words. */
const STATUS = {
  active: { text: 'Aktiv', tone: 'success' },
  blocked: { text: 'Sperret', tone: 'danger' },
  ending: { text: 'Under oppsigelse', tone: 'warning' },
} as const
</script>

<template>
  <VdStack
    class="abonnementer"
    gap="l"
  >
    <VdHeading :level="1">
      Dine abonnementer
    </VdHeading>
    <VdStack
      v-if="subscriptions.length > 0"
      as="ul"
      gap="m"
    >
      <VdCard
        v-for="subscription in subscriptions"
        :key="subscription.id"
        as="li"
        :heading="subscription.name"
        :heading-level="2"
      >
        <VdStack gap="s">
          <VdText>Mobilnummer: {{ subscription.number }}</VdText>
          <!-- Each meter is named for its subscription, so no two on the page have the same name. -->
          <VdMeter
            :label="`Data brukt på ${subscription.name}`"
            :value="subscription.usedGb"
            :max="subscription.includedGb"
            :value-text="usageOf(subscription)"
            :thresholds="{ warning: 0.8, danger: 1 }"
          />
          <VdText>Pris: {{ subscription.pricePerMonth }} kr/md.</VdText>
          <VdText>
            Status:
            <VdText
              as="strong"
              :tone="STATUS[subscription.status].tone"
            >
              {{ STATUS[subscription.status].text }}
            </VdText>
          </VdText>
        </VdStack>
        <template #footer>
          <VdButton :href="`/abonnement/${subscription.id}`">
            Se detaljer for {{ subscription.name }}
          </VdButton>
        </template>
      </VdCard>
    </VdStack>
    <VdStack
      v-else
      gap="m"
      align="start"
    >
      <VdText>Du har ingen abonnementer ennå.</VdText>
      <VdButton
        variant="primary"
        href="/bestill"
      >
        Bestill abonnement
      </VdButton>
    </VdStack>
  </VdStack>
</template>

<style scoped>
.abonnementer {
  max-inline-size: var(--vd-size-content-max);
  padding: var(--vd-space-l);
}
</style>
