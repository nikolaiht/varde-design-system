<script setup lang="ts">
import { VdMeter } from '@varde/vue'
</script>

<template>
  <VdMeter
    label="Ringeminutter til utlandet"
    :value="300"
    :max="300"
    value-text="300 av 300 minutter brukt"
    :thresholds="{ warning: 0.75, danger: 0.95 }"
  />
</template>
