<script setup lang="ts">
import { VdStack, VdText } from '@varde/vue'
</script>

<template>
  <VdStack gap="s">
    <VdText size="l">
      Mobilen din er til reparasjon.
    </VdText>
    <VdText>Verkstedet regner med å være ferdig 12. mars.</VdText>
    <VdText
      size="s"
      tone="subtle"
    >
      Sist oppdatert i dag kl. 09.15.
    </VdText>
    <VdText
      tone="success"
      weight="medium"
    >
      Skademeldingen er godkjent.
    </VdText>
    <VdText
      tone="warning"
      weight="medium"
    >
      Kvitteringen må lastes opp innen fredag.
    </VdText>
    <VdText
      tone="danger"
      weight="medium"
    >
      Fristen for kvitteringen gikk ut 3. mars.
    </VdText>
  </VdStack>
</template>
