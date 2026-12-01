<script setup lang="ts">
import { VdCard, VdMeter, VdStack } from '@varde/vue'
</script>

<template>
  <VdCard
    heading="Bruk i utlandet i juli"
    :heading-level="2"
  >
    <VdStack gap="m">
      <VdMeter
        label="Ringeminutter"
        :value="234"
        :max="300"
        value-text="234 av 300 minutter brukt"
        :thresholds="{ warning: 0.75, danger: 0.95 }"
      />
      <VdMeter
        label="Tekstmeldinger"
        :value="40"
        :max="200"
        value-text="40 av 200 meldinger sendt"
        :thresholds="{ warning: 0.75, danger: 0.95 }"
      />
    </VdStack>
  </VdCard>
</template>
