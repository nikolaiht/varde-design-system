<script setup lang="ts">
import { VdMeter } from '@varde/vue'
</script>

<template>
  <VdMeter
    label="Ringeminutter til utlandet"
    :value="84"
    :max="300"
    value-text="84 av 300 minutter brukt"
  />
</template>
