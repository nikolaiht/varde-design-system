<script setup lang="ts">
import { VdAlert, VdStack } from '@varde/vue'
</script>

<template>
  <VdStack gap="s">
    <VdAlert>Kundeservice holder åpent til kl. 20 i kveld.</VdAlert>
    <VdAlert tone="success">
      Nummeret ditt er flyttet til Varde.
    </VdAlert>
    <VdAlert tone="warning">
      PIN-koden er tastet feil to ganger. Du har ett forsøk igjen.
    </VdAlert>
    <VdAlert tone="danger">
      SIM-kortet er låst. Du trenger PUK-koden for å låse det opp.
    </VdAlert>
  </VdStack>
</template>
