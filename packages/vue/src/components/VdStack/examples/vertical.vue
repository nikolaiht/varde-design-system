<script setup lang="ts">
import { VdHeading, VdStack, VdText } from '@varde/vue'
</script>

<template>
  <VdStack gap="s">
    <VdHeading :level="2">
      Åpningstider
    </VdHeading>
    <VdText>Kundeservice svarer på telefon alle hverdager fra kl. 8 til kl. 20.</VdText>
    <VdText tone="subtle">
      Stengt på helligdager.
    </VdText>
  </VdStack>
</template>
