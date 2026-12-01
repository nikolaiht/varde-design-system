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
      disabled
    >
      Flytt nummeret
    </VdButton>
    <VdButton disabled>
      Se skadesaken
    </VdButton>
    <VdButton
      href="/forsikring/vilkar"
      disabled
    >
      Last ned vilkårene
    </VdButton>
  </VdStack>
</template>
