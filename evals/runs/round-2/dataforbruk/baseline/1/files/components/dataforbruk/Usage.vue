<script setup lang="ts">
import { computed } from 'vue'

defineOptions({ name: 'DataforbrukUsage' })

const props = defineProps<{
  includedGb: number
  usedGb: number | null
}>()

/** The share of the data from which the customer is warned. */
const WARNING_SHARE = 0.8

const gb = new Intl.NumberFormat('nb-NO', { maximumFractionDigits: 2 })

const usageText = computed(() =>
  props.usedGb === null ? '' : `${gb.format(props.usedGb)} GB av ${gb.format(props.includedGb)} GB`,
)

const isFull = computed(() => props.usedGb !== null && props.usedGb >= props.includedGb)

const isNearlyFull = computed(
  () => props.usedGb !== null && !isFull.value && props.usedGb >= props.includedGb * WARNING_SHARE,
)
</script>

<template>
  <VdStack gap="m">
    <VdText v-if="usedGb === null">
      Forbruket er ikke tilgjengelig akkurat nå.
    </VdText>

    <template v-else>
      <VdMeter
        label="Brukt denne måneden"
        :value="usedGb"
        :max="includedGb"
        :value-text="usageText"
      />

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
    </template>
  </VdStack>
</template>
