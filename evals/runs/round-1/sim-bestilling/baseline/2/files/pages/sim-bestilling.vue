<script setup lang="ts">
import { orderSim, type SimOrder } from '~/data/sim-bestilling'

useHead({ title: 'Bestill nytt SIM – Varde Min side' })

const scenario = useScenario()

const pending = ref(false)
const saveError = ref('')
const placedOrder = ref<SimOrder | null>(null)

async function submit(order: SimOrder) {
  if (pending.value) return
  pending.value = true
  saveError.value = ''
  try {
    const result = await orderSim(order, scenario)
    if (result.ok) {
      placedOrder.value = order
    }
    else {
      saveError.value = result.message
    }
  }
  finally {
    pending.value = false
  }
}
</script>

<template>
  <VdStack
    gap="l"
    class="sim-bestilling"
  >
    <VdHeading :level="1">
      Bestill nytt SIM
    </VdHeading>

    <SimBestillingSimReceipt
      v-if="placedOrder"
      :order="placedOrder"
    />
    <SimBestillingSimOrderForm
      v-else
      :save-error="saveError"
      :pending="pending"
      @submit="submit"
    />
  </VdStack>
</template>

<style scoped>
.sim-bestilling {
  max-inline-size: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-xl) var(--vd-space-m);
}
</style>
