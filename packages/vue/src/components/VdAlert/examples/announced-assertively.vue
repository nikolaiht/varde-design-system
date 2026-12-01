<script setup lang="ts">
import { VdAlert, VdButton, VdStack } from '@varde/vue'
import { ref } from 'vue'

const failed = ref(false)
</script>

<template>
  <VdStack
    gap="s"
    align="start"
  >
    <VdButton
      variant="primary"
      @click="failed = true"
    >
      Flytt nummeret
    </VdButton>
    <!-- The alert is in the page from the start, closed. Opening it is what a screen reader reads out, at once. -->
    <VdAlert
      tone="danger"
      announce="assertive"
      title="Nummeret ble ikke flyttet"
      :open="failed"
    >
      Fødselsdatoen du oppga, stemmer ikke med den operatøren din har registrert.
    </VdAlert>
  </VdStack>
</template>
