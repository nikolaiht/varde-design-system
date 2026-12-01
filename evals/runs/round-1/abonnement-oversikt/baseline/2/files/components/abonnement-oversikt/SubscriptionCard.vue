<script setup lang="ts">
import type { Subscription } from '~/data/abonnement-oversikt'
import { formatPrice, formatStatus, formatUsage } from './format'

const props = defineProps<{ subscription: Subscription }>()

const usage = computed(() => formatUsage(props.subscription.usedGb, props.subscription.includedGb))
</script>

<template>
  <VdCard
    as="li"
    :heading="subscription.name"
    :heading-level="2"
  >
    <VdStack gap="m">
      <dl class="subscription-card__facts">
        <dt>Mobilnummer</dt>
        <dd>{{ subscription.number }}</dd>
      </dl>
      <VdMeter
        label="Data brukt denne måneden"
        :value="subscription.usedGb"
        :max="subscription.includedGb"
        :value-text="usage"
      />
      <dl class="subscription-card__facts">
        <dt>Pris</dt>
        <dd>{{ formatPrice(subscription.pricePerMonth) }}</dd>
        <dt>Status</dt>
        <dd>{{ formatStatus(subscription.status) }}</dd>
      </dl>
    </VdStack>
    <template #footer>
      <VdButton :href="`/abonnement/${subscription.id}`">
        Se detaljer for {{ subscription.name }}
      </VdButton>
    </template>
  </VdCard>
</template>

<style scoped>
.subscription-card__facts {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: var(--vd-space-xs) var(--vd-space-m);
  margin: 0;
}

.subscription-card__facts dt {
  color: var(--vd-color-text-subtle);
  font-size: var(--vd-font-size-s);
  line-height: var(--vd-line-height-base);
  align-self: baseline;
}

.subscription-card__facts dd {
  margin: 0;
  color: var(--vd-color-text-default);
  font-weight: var(--vd-font-weight-medium);
  align-self: baseline;
}
</style>
