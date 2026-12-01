<script setup lang="ts">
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
    <VdStack gap="xs">
      <VdText as="p">
        Berørte tjenester: {{ fault.affected }}
      </VdText>
      <VdText as="p">
        Feilen startet: {{ fault.since }}
      </VdText>
    </VdStack>
  </VdCard>
  <VdCard
    v-else
    surface="subtle"
  >
    <VdStack gap="xs">
      <VdText
        as="p"
        size="l"
        weight="bold"
      >
        Ingen kjente feil
      </VdText>
      <VdText as="p">
        Mobilnettet fungerer som det skal.
      </VdText>
    </VdStack>
  </VdCard>
</template>
