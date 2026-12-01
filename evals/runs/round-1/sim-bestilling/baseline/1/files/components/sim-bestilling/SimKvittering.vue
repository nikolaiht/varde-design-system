<script setup lang="ts">
import type { SimOrder } from '~/data/sim-bestilling'

const props = defineProps<{
  /** The order that was received. */
  order: SimOrder
}>()

const heading = ref<{ focus: () => void } | null>(null)

onMounted(() => {
  heading.value?.focus()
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
    <template v-if="props.order.type === 'physical'">
      <VdText as="p">
        Vi sender SIM-kortet til {{ props.order.address }}, {{ props.order.postalCode }} {{ props.order.city }}.
      </VdText>
      <VdText as="p">
        Det kommer i posten innen fem virkedager.
      </VdText>
    </template>
    <template v-else>
      <VdText as="p">
        Vi sender QR-koden til {{ props.order.email }}.
      </VdText>
      <VdText as="p">
        Den kommer i løpet av noen minutter.
      </VdText>
    </template>
  </VdStack>
</template>
