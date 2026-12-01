<script setup lang="ts">
import { VdButton, VdStack } from '@varde/vue'
</script>

<template>
  <VdStack
    direction="horizontal"
    gap="m"
    wrap
  >
    <VdButton
      variant="primary"
      href="/dekning"
    >
      Se dekningskartet
    </VdButton>
    <VdButton href="/kundeservice/apningstider">
      Se åpningstidene
    </VdButton>
  </VdStack>
</template>
