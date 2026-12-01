<script setup lang="ts">
import { VdCard, VdStack, VdText } from '@varde/vue'
</script>

<template>
  <VdStack
    as="ul"
    gap="m"
  >
    <VdCard
      as="li"
      heading="Bruk i utlandet"
      :heading-level="3"
      href="/hjelp/utland"
    >
      <VdText>Priser og sperrer når du reiser</VdText>
    </VdCard>
    <VdCard
      as="li"
      heading="PIN og PUK"
      :heading-level="3"
      href="/hjelp/pin-og-puk"
    >
      <VdText>Kodene som låser opp SIM-kortet</VdText>
    </VdCard>
    <VdCard
      as="li"
      heading="Viderekobling"
      :heading-level="3"
      href="/hjelp/viderekobling"
    >
      <VdText>Send anropene dine til et annet nummer</VdText>
    </VdCard>
  </VdStack>
</template>
