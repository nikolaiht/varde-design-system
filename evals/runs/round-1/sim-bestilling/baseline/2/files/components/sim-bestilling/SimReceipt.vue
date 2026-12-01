<script setup lang="ts">
import type { SimOrder } from '~/data/sim-bestilling'

const props = defineProps<{ order: SimOrder }>()

const heading = ref<{ focus: () => void } | null>(null)

onMounted(() => {
  heading.value?.focus()
})

const destination = computed(() =>
  props.order.type === 'physical'
    ? `Vi sender SIM-kortet til ${props.order.address}, ${props.order.postalCode} ${props.order.city}.`
    : `Vi sender QR-koden til ${props.order.email}.`,
)

const when = computed(() =>
  props.order.type === 'physical'
    ? 'Det kommer i posten innen fem virkedager.'
    : 'Den kommer i løpet av noen minutter.',
)
</script>

<template>
  <VdStack
    as="section"
    gap="s"
    aria-labelledby="sim-kvittering-overskrift"
  >
    <VdHeading
      id="sim-kvittering-overskrift"
      ref="heading"
      :level="2"
    >
      Bestillingen er mottatt
    </VdHeading>
    <VdText as="p">
      {{ destination }}
    </VdText>
    <VdText as="p">
      {{ when }}
    </VdText>
  </VdStack>
</template>
