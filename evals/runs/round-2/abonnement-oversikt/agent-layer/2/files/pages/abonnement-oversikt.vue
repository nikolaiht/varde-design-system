<script setup lang="ts">
import { VdAlert, VdButton, VdHeading, VdStack } from '@varde/vue'
import SubscriptionCard from '~/components/abonnement-oversikt/SubscriptionCard.vue'
import { getSubscriptions } from '~/data/abonnement-oversikt'

const scenario = useScenario()

const { data } = await useAsyncData(
  `abonnement-oversikt-${scenario}`,
  () => getSubscriptions(scenario),
)

const subscriptions = computed(() => data.value ?? [])
</script>

<template>
  <main class="page">
    <VdStack gap="xl">
      <VdHeading :level="1">
        Dine abonnementer
      </VdHeading>
      <VdStack
        v-if="subscriptions.length > 0"
        as="ul"
        gap="l"
        class="list"
      >
        <SubscriptionCard
          v-for="subscription in subscriptions"
          :key="subscription.id"
          :subscription="subscription"
        />
      </VdStack>
      <VdAlert v-else>
        Du har ingen abonnementer ennå.
        <template #actions>
          <VdButton
            variant="primary"
            href="/bestill"
          >
            Bestill abonnement
          </VdButton>
        </template>
      </VdAlert>
    </VdStack>
  </main>
</template>

<style scoped>
.page {
  max-inline-size: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-3xl) var(--vd-space-m);
}

.list {
  padding: 0;
  list-style: none;
}
</style>
