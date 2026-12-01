<script setup lang="ts">
import { ref } from 'vue'
import type { SimOrder } from '~/data/sim-bestilling'

defineProps<{
  /** The order that was received. */
  order: SimOrder
}>()

const heading = ref<{ focus: () => void } | null>(null)

defineExpose({
  /** Moves keyboard focus to the heading of the receipt, so a screen reader reads it. */
  focus: () => heading.value?.focus(),
})
</script>

<template>
  <VdStack gap="s">
    <VdHeading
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
