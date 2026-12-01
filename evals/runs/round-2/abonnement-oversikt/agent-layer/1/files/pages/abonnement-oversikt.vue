<script setup lang="ts">
import { VdButton, VdHeading, VdStack, VdText } from '@varde/vue'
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
  <div class="abonnement-oversikt">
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
  </div>
</template>

<style scoped>
.abonnement-oversikt {
  max-inline-size: var(--vd-size-content-max);
  padding: var(--vd-space-xl) var(--vd-space-m);
}
</style>
