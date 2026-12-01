<script setup lang="ts">
import { VdAlert, VdMeter, VdStack, VdText } from '@varde/vue'
import { computed } from 'vue'
import type { DataUsage } from '~/data/dataforbruk'

const props = defineProps<{ usage: DataUsage }>()

const WARNING_SHARE = 0.8

const formatGb = (gb: number): string =>
  `${gb.toLocaleString('nb-NO', { maximumFractionDigits: 2 })} GB`

const usedGb = computed(() => props.usage.usedGb)

const usageText = computed(() =>
  usedGb.value === null ? '' : `${formatGb(usedGb.value)} av ${formatGb(props.usage.includedGb)}`,
)

const share = computed(() =>
  usedGb.value === null || props.usage.includedGb <= 0 ? null : usedGb.value / props.usage.includedGb,
)

const isUsedUp = computed(() => share.value !== null && share.value >= 1)
const isNearlyUsedUp = computed(() => share.value !== null && share.value >= WARNING_SHARE && share.value < 1)
</script>

<template>
  <VdStack gap="m">
    <VdText v-if="usedGb === null">
      Forbruket er ikke tilgjengelig akkurat nå.
    </VdText>
    <template v-else>
      <VdMeter
        label="Data brukt denne måneden"
        :value="usedGb"
        :max="usage.includedGb"
        :value-text="usageText"
      />
      <VdAlert
        v-if="isUsedUp"
        tone="danger"
        title="Dataen er brukt opp"
      >
        Hastigheten er satt ned resten av måneden. Kjøp ekstra data for å få full hastighet igjen.
      </VdAlert>
      <VdAlert
        v-else-if="isNearlyUsedUp"
        tone="warning"
        title="Du har snart brukt opp dataen"
      >
        Når all dataen er brukt, settes hastigheten ned resten av måneden.
      </VdAlert>
    </template>
  </VdStack>
</template>
