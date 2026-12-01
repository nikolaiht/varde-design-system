<script setup lang="ts">
import type { Subscription } from '~/data/abonnement-oversikt'
import { formatPrice, formatUsage, STATUS_TEXT, STATUS_TONE } from './format'

const props = defineProps<{
  subscription: Subscription
}>()

const usage = computed(() => formatUsage(props.subscription.usedGb, props.subscription.includedGb))
</script>

<template>
  <VdCard
    as="li"
    :heading="subscription.name"
    :heading-level="2"
  >
    <VdStack gap="s">
      <VdText as="p">
        {{ subscription.number }}
      </VdText>
      <VdMeter
        label="Data brukt denne måneden"
        :value="subscription.usedGb"
        :max="subscription.includedGb"
        :value-text="usage"
      />
      <VdText as="p">
        {{ formatPrice(subscription.pricePerMonth) }}
      </VdText>
      <VdText
        as="p"
        weight="medium"
        :tone="STATUS_TONE[subscription.status]"
      >
        {{ STATUS_TEXT[subscription.status] }}
      </VdText>
    </VdStack>
    <template #footer>
      <VdButton :href="`/abonnement/${subscription.id}`">
        Se detaljer for {{ subscription.name }}
      </VdButton>
    </template>
  </VdCard>
</template>
