<script setup lang="ts">
import { VdButton, VdStack } from '@varde/vue'
</script>

<template>
  <VdStack
    direction="horizontal"
    gap="m"
    wrap
  >
    <VdButton variant="primary">
      Lagre hilsenen
    </VdButton>
    <VdButton variant="secondary">
      Hør hilsenen
    </VdButton>
    <VdButton variant="ghost">
      Avbryt
    </VdButton>
    <VdButton variant="danger">
      Slett hilsenen
    </VdButton>
  </VdStack>
</template>
