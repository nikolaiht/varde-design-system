<script setup lang="ts">
import type { Subscription } from '~/data/abonnement-oversikt'

const props = defineProps<{
  subscription: Subscription
}>()

const numberFormat = new Intl.NumberFormat('nb-NO', { maximumFractionDigits: 2 })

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
  () =>
    `${numberFormat.format(props.subscription.usedGb)} GB av ${numberFormat.format(props.subscription.includedGb)} GB`,
)
const priceText = computed(() => `${numberFormat.format(props.subscription.pricePerMonth)} kr/md.`)
</script>

<template>
  <VdCard
    as="li"
    :heading="subscription.name"
    :heading-level="2"
  >
    <VdStack gap="m">
      <VdText
        as="p"
        size="l"
      >
        {{ subscription.number }}
      </VdText>
      <VdMeter
        label="Data brukt denne måneden"
        :value="subscription.usedGb"
        :max="subscription.includedGb"
        :value-text="usageText"
      />
      <VdStack
        direction="horizontal"
        gap="m"
        justify="between"
        align="baseline"
        wrap
      >
        <VdText
          as="p"
          weight="bold"
        >
          {{ priceText }}
        </VdText>
        <VdText
          as="p"
          weight="medium"
          :tone="STATUS_TONE[subscription.status]"
        >
          {{ STATUS_TEXT[subscription.status] }}
        </VdText>
      </VdStack>
    </VdStack>
    <template #footer>
      <VdButton :href="`/abonnement/${subscription.id}`">
        Se detaljer for {{ subscription.name }}
      </VdButton>
    </template>
  </VdCard>
</template>
