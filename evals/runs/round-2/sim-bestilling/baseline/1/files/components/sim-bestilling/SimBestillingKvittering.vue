<script setup lang="ts">
import { onMounted, useTemplateRef } from 'vue'
import type { SimOrder } from '~/data/sim-bestilling'

defineProps<{
  /** The order that was received. */
  order: SimOrder
}>()

const heading = useTemplateRef('heading')

// The receipt replaces the form the customer was working in: move focus to its heading so a
// screen reader reads it, and the Tab key goes on from there.
onMounted(() => {
  heading.value?.focus()
})
</script>

<template>
  <VdStack
    as="section"
    gap="s"
    aria-labelledby="sim-bestilling-kvittering"
  >
    <VdHeading
      id="sim-bestilling-kvittering"
      ref="heading"
      :level="2"
    >
      Bestillingen er mottatt
    </VdHeading>
    <template v-if="order.type === 'physical'">
      <VdText as="p">
        Vi sender SIM-kortet til {{ order.address }}, {{ order.postalCode }} {{ order.city }}.
      </VdText>
      <VdText as="p">
        Det kommer i posten innen fem virkedager.
      </VdText>
    </template>
    <template v-else>
      <VdText as="p">
        Vi sender QR-koden til {{ order.email }}.
      </VdText>
      <VdText as="p">
        Den kommer i løpet av noen minutter.
      </VdText>
    </template>
  </VdStack>
</template>
