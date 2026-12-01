<script setup lang="ts">
import { VdCard, VdStack, VdText } from '@varde/vue'
import type { Fault } from '~/data/driftsmelding'

defineProps<{
  /** The fault there is now, or `null` when there is none. */
  fault: Fault | null
}>()
</script>

<template>
  <VdCard
    v-if="fault"
    as="section"
    :heading="fault.title"
    :heading-level="2"
  >
    <VdStack gap="2xs">
      <VdText>Berørte tjenester: {{ fault.affected }}</VdText>
      <VdText>Feilen startet: {{ fault.since }}</VdText>
    </VdStack>
  </VdCard>
  <VdCard v-else>
    <VdStack gap="2xs">
      <VdText weight="bold">
        Ingen kjente feil
      </VdText>
      <VdText>Mobilnettet fungerer som det skal.</VdText>
    </VdStack>
  </VdCard>
</template>
