<script setup lang="ts">
import { VdButton, VdStack } from '@varde/vue'
</script>

<template>
  <VdStack
    gap="m"
    align="start"
  >
    <VdButton variant="primary">
      Send meg en skademeldingsbekreftelse på e-post når forsikringsselskapet har behandlet skadesaken min
    </VdButton>
    <VdButton loading>
      Henter skademeldingsbekreftelsen og alle vedleggene som hører til mobilforsikringen din
    </VdButton>
    <VdButton href="/forsikring/skadesaker">
      Se alle skadesakene på mobilforsikringen og last ned skademeldingsbekreftelsen som en fil
    </VdButton>
  </VdStack>
</template>
