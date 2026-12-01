<script setup lang="ts">
import { VdButton, VdCard, VdText } from '@varde/vue'
import { nextTick, ref, useTemplateRef } from 'vue'

const collected = ref(false)
const repair = useTemplateRef<InstanceType<typeof VdCard>>('repair')

async function collect(): Promise<void> {
  collected.value = true
  // The button that had focus is gone from the card. After the next tick the card shows what it
  // now says, and its heading takes the focus.
  await nextTick()
  repair.value?.focus()
}
</script>

<template>
  <VdCard
    ref="repair"
    as="section"
    heading="Reparasjon av telefonen"
    :heading-level="2"
  >
    <VdText v-if="collected">
      Du hentet telefonen i dag.
    </VdText>
    <VdText v-else>
      Telefonen er ferdig reparert og ligger i butikken i Storgata.
    </VdText>
    <template
      v-if="!collected"
      #footer
    >
      <VdButton @click="collect">
        Jeg har hentet telefonen
      </VdButton>
    </template>
  </VdCard>
</template>
