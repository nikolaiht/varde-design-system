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
      loading
      loading-label="Sender"
    >
      Send skademeldingen
    </VdButton>
    <VdButton loading>
      Lagre hilsenen
    </VdButton>
  </VdStack>
</template>
