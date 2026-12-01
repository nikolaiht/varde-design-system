<script setup lang="ts">
import { VdAlert, VdButton, VdHeading, VdStack } from '@varde/vue'
import AbonnementKort from '~/components/abonnement-oversikt/AbonnementKort.vue'
import { getSubscriptions } from '~/data/abonnement-oversikt'

const scenario = useScenario()
const { data: subscriptions } = await useAsyncData(
  `abonnement-oversikt-${scenario}`,
  () => getSubscriptions(scenario),
  { default: () => [] },
)
</script>

<template>
  <main class="abonnement-oversikt">
    <VdStack gap="l">
      <VdHeading :level="1">
        Dine abonnementer
      </VdHeading>
      <VdStack
        v-if="subscriptions.length > 0"
        as="ul"
        gap="m"
      >
        <AbonnementKort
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
.abonnement-oversikt {
  max-inline-size: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-l) var(--vd-space-m);
}
</style>
