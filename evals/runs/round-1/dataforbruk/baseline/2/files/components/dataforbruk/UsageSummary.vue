<script setup lang="ts">
import type { DataUsage } from '~/data/dataforbruk'

const props = defineProps<{
  usage: DataUsage
}>()

const gbFormat = new Intl.NumberFormat('nb-NO', { maximumFractionDigits: 2 })

function formatGb(value: number): string {
  return `${gbFormat.format(value)} GB`
}

const usedGb = computed(() => props.usage.usedGb)

const usageText = computed(() =>
  usedGb.value === null
    ? ''
    : `${formatGb(usedGb.value)} av ${formatGb(props.usage.includedGb)}`,
)

const isFull = computed(
  () => usedGb.value !== null && usedGb.value >= props.usage.includedGb,
)

// 80 % or more, but not all. Compared as `used * 5 >= included * 4` so that exactly
// 80 % is not lost to floating-point rounding.
const isNearlyFull = computed(
  () =>
    usedGb.value !== null
    && !isFull.value
    && usedGb.value * 5 >= props.usage.includedGb * 4,
)
</script>

<template>
  <VdStack gap="m">
    <VdCard
      as="section"
      :heading="usage.subscription"
      :heading-level="2"
    >
      <VdStack gap="m">
        <VdText
          as="p"
          tone="subtle"
        >
          Mobilnummer {{ usage.number }}
        </VdText>

        <VdMeter
          v-if="usedGb !== null"
          label="Brukt denne måneden"
          :value="usedGb"
          :max="usage.includedGb"
          :value-text="usageText"
        />
        <VdText
          v-else
          as="p"
        >
          Forbruket er ikke tilgjengelig akkurat nå.
        </VdText>
      </VdStack>
    </VdCard>

    <VdAlert
      v-if="isFull"
      tone="danger"
      title="Dataen er brukt opp"
    >
      Hastigheten er satt ned resten av måneden. Kjøp ekstra data for å få full hastighet igjen.
    </VdAlert>
    <VdAlert
      v-else-if="isNearlyFull"
      tone="warning"
      title="Du har snart brukt opp dataen"
    >
      Når all dataen er brukt, settes hastigheten ned resten av måneden.
    </VdAlert>
  </VdStack>
</template>
