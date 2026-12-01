<script setup lang="ts">
import type { Fault } from '~/data/driftsmelding'

defineProps<{ fault: Fault }>()
</script>

<template>
  <VdCard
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
</template>
