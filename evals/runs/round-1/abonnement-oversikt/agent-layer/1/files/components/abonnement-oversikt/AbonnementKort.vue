<script setup lang="ts">
import { VdButton, VdCard, VdMeter, VdStack, VdText } from '@varde/vue'
import { computed } from 'vue'
import type { Subscription } from '~/data/abonnement-oversikt'

const props = defineProps<{ subscription: Subscription }>()

const gbFormat = new Intl.NumberFormat('nb-NO', { maximumFractionDigits: 2 })
const krFormat = new Intl.NumberFormat('nb-NO', { maximumFractionDigits: 0 })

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

const usage = computed(
  () => `${gbFormat.format(props.subscription.usedGb)} GB av ${gbFormat.format(props.subscription.includedGb)} GB`,
)
const price = computed(() => `${krFormat.format(props.subscription.pricePerMonth)} kr/md.`)
</script>

<template>
  <VdCard
    as="li"
    :heading="subscription.name"
    :heading-level="2"
  >
    <VdStack gap="s">
      <VdText>{{ subscription.number }}</VdText>
      <VdMeter
        :label="`Data brukt denne måneden på ${subscription.name}`"
        :value="subscription.usedGb"
        :max="subscription.includedGb"
        :value-text="usage"
      />
      <VdText weight="medium">
        {{ price }}
      </VdText>
      <VdText
        :tone="STATUS_TONE[subscription.status]"
        weight="medium"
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
