<script setup lang="ts">
import { VdAlert, VdButton } from '@varde/vue'
</script>

<template>
  <VdAlert
    tone="warning"
    title="Skadesaken mangler kvittering"
  >
    Last opp kjøpskvitteringen for mobilen innen 14 dager, ellers avslutter vi saken.
    <template #actions>
      <VdButton>Last opp kvittering</VdButton>
    </template>
  </VdAlert>
</template>
