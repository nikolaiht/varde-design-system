<script setup lang="ts">
import { VdAlert, VdButton, VdStack } from '@varde/vue'
import { ref } from 'vue'

const saved = ref(false)
</script>

<template>
  <VdStack
    gap="s"
    align="start"
  >
    <VdButton
      variant="primary"
      @click="saved = true"
    >
      Lagre
    </VdButton>
    <!-- The alert is in the page from the start, closed. Opening it is what a screen reader reads out. -->
    <VdAlert
      tone="success"
      announce="polite"
      :open="saved"
    >
      Kontaktvalgene dine er lagret.
    </VdAlert>
  </VdStack>
</template>
