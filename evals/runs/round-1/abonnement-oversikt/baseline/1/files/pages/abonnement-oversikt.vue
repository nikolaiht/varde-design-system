<script setup lang="ts">
import { getSubscriptions } from '~/data/abonnement-oversikt'
import SubscriptionCard from '~/components/abonnement-oversikt/SubscriptionCard.vue'

useHead({ title: 'Dine abonnementer – Varde Min side' })

const route = useRoute()
const scenario = computed(() => {
  // Leses på nytt når `?scenario=` endres.
  void route.query.scenario
  return useScenario()
})

const { data: subscriptions } = await useAsyncData(
  () => `abonnement-oversikt-${scenario.value}`,
  () => getSubscriptions(scenario.value),
  { default: () => [] },
)
</script>

<template>
  <div class="abonnement-oversikt">
    <VdStack gap="l">
      <VdHeading :level="1">
        Dine abonnementer
      </VdHeading>

      <VdStack
        v-if="subscriptions.length > 0"
        as="ul"
        gap="m"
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
        <VdText as="p">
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
  padding: var(--vd-space-xl) var(--vd-space-m);
}

.abonnement-oversikt__list {
  list-style: none;
  margin: 0;
  padding: 0;
}
</style>
