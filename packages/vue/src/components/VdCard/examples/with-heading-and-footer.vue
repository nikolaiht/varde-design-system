<script setup lang="ts">
import { VdButton, VdCard, VdText } from '@varde/vue'
</script>

<template>
  <VdCard
    as="section"
    surface="subtle"
    heading="Viderekobling"
    :heading-level="2"
  >
    <VdText>Anrop du ikke svarer på, sendes til jobbnummeret ditt.</VdText>
    <template #footer>
      <VdButton variant="primary">
        Endre viderekoblingen
      </VdButton>
    </template>
  </VdCard>
</template>
