<script setup lang="ts">
import SubscriptionCard from '~/components/abonnement-oversikt/SubscriptionCard.vue'
import { getSubscriptions } from '~/data/abonnement-oversikt'

useHead({ title: 'Dine abonnementer – Varde Min side' })

const scenario = useScenario()

const { data: subscriptions } = await useAsyncData(
  `abonnement-oversikt-${scenario}`,
  () => getSubscriptions(scenario),
  { default: () => [] },
)
</script>

<template>
  <div class="abonnement-oversikt">
    <VdStack gap="xl">
      <VdHeading :level="1">
        Dine abonnementer
      </VdHeading>
      <VdStack
        v-if="subscriptions.length > 0"
        as="ul"
        gap="l"
        class="abonnement-oversikt__list"
      >
        <SubscriptionCard
          v-for="subscription in subscriptions"
          :key="subscription.id"
          :subscription="subscription"
        />
      </VdStack>
      <VdStack
        v-else
        gap="m"
        align="start"
      >
        <VdText
          as="p"
          size="l"
        >
          Du har ingen abonnementer ennå.
        </VdText>
        <VdButton
          variant="primary"
          href="/bestill"
        >
          Bestill abonnement
        </VdButton>
      </VdStack>
    </VdStack>
  </div>
</template>

<style scoped>
.abonnement-oversikt {
  max-inline-size: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-l) var(--vd-space-m);
}

.abonnement-oversikt__list {
  list-style: none;
  margin: 0;
  padding: 0;
}
</style>
