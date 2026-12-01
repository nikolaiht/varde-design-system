<script setup lang="ts">
import { VdButton, VdCard, VdMeter, VdStack, VdText } from '@varde/vue'
import { computed } from 'vue'
import type { Subscription } from '~/data/abonnement-oversikt'

const props = defineProps<{
  subscription: Subscription
}>()

const numberFormat = new Intl.NumberFormat('nb-NO', { maximumFractionDigits: 2 })
const priceFormat = new Intl.NumberFormat('nb-NO', { maximumFractionDigits: 0 })

const STATUS_TEXT: Record<Subscription['status'], string> = {
  active: 'Aktiv',
  blocked: 'Sperret',
  ending: 'Under oppsigelse',
}

const STATUS_TONE: Record<Subscription['status'], 'success' | 'danger' | 'warning'> = {
  active: 'success',
  blocked: 'danger',
  ending: 'warning',
}

const usageText = computed(
  () => `${numberFormat.format(props.subscription.usedGb)} GB av ${numberFormat.format(props.subscription.includedGb)} GB`,
)
const priceText = computed(() => `${priceFormat.format(props.subscription.pricePerMonth)} kr/md.`)
</script>

<template>
  <VdCard
    as="li"
    :heading="subscription.name"
    :heading-level="2"
  >
    <VdStack gap="m">
      <VdMeter
        :label="`Data brukt denne måneden på ${subscription.name}`"
        :value="subscription.usedGb"
        :max="subscription.includedGb"
        :value-text="usageText"
      />
      <dl class="abonnement-fakta">
        <div class="abonnement-fakta__rad">
          <dt>Mobilnummer</dt>
          <dd>{{ subscription.number }}</dd>
        </div>
        <div class="abonnement-fakta__rad">
          <dt>Pris</dt>
          <dd>{{ priceText }}</dd>
        </div>
        <div class="abonnement-fakta__rad">
          <dt>Status</dt>
          <dd>
            <VdText
              as="span"
              :tone="STATUS_TONE[subscription.status]"
              weight="medium"
            >
              {{ STATUS_TEXT[subscription.status] }}
            </VdText>
          </dd>
        </div>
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
.abonnement-fakta {
  display: grid;
  gap: var(--vd-space-xs);
  margin: 0;
}

.abonnement-fakta__rad {
  display: flex;
  flex-wrap: wrap;
  gap: var(--vd-space-s);
}

.abonnement-fakta dt {
  color: var(--vd-color-text-subtle);
}

.abonnement-fakta dt::after {
  content: ':';
}

.abonnement-fakta dd {
  margin: 0;
  color: var(--vd-color-text-default);
}
</style>
