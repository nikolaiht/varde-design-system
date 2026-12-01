<script setup lang="ts">
import { VdStack, VdSwitch } from '@varde/vue'
</script>

<template>
  <VdStack gap="s">
    <VdSwitch
      label="Bruk i utlandet"
      description="Kan ikke endres mens mobilen er meldt stjålet."
      disabled
    />
    <VdSwitch
      label="Skjult nummer"
      :model-value="true"
      disabled
    />
  </VdStack>
</template>
