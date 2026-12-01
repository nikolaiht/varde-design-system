<script setup lang="ts">
import { VdAlert, VdButton } from '@varde/vue'
</script>

<template>
  <VdAlert
    tone="warning"
    title="Vi klarte ikke å sende skademeldingsbekreftelsen til e-postadressen som er registrert på mobilforsikringen din"
  >
    Kontroller at e-postadressen er riktig skrevet, og be om en ny skademeldingsbekreftelse hvis den ikke har kommet innen i morgen.
    <template #actions>
      <VdButton>Send skademeldingsbekreftelsen på nytt til e-postadressen min</VdButton>
      <VdButton variant="ghost">
        Endre e-postadressen som skademeldingsbekreftelsen sendes til
      </VdButton>
    </template>
  </VdAlert>
</template>
