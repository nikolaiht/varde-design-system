<script setup lang="ts">
import SubscriptionCard from '~/components/abonnement-oversikt/SubscriptionCard.vue'
import { getSubscriptions } from '~/data/abonnement-oversikt'

// A new scenario in the address gives a new page, which reads its own data.
definePageMeta({ key: (route) => route.fullPath })

useHead({ title: 'Dine abonnementer' })

const scenario = useScenario()
const { data } = await useAsyncData(`abonnement-oversikt:${scenario}`, () => getSubscriptions(scenario))
const subscriptions = computed(() => data.value ?? [])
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
  max-width: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-2xl) var(--vd-space-m);
}

.abonnement-oversikt__list {
  margin: 0;
  padding: 0;
  list-style: none;
}
</style>
