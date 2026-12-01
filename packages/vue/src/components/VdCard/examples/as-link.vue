<script setup lang="ts">
import { VdButton, VdCard, VdText } from '@varde/vue'
</script>

<template>
  <VdCard
    as="article"
    heading="Mobilforsikring"
    :heading-level="2"
    href="/forsikring"
  >
    <VdText>Skadesaken din er til behandling. Vi mangler kjøpskvitteringen for mobilen.</VdText>
    <template #footer>
      <VdButton>Last opp kvittering</VdButton>
    </template>
  </VdCard>
</template>
