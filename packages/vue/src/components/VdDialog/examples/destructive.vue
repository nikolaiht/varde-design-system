<script setup lang="ts">
import { VdButton, VdDialog, VdText } from '@varde/vue'
import { ref } from 'vue'

const open = ref(false)
</script>

<template>
  <VdButton @click="open = true">
    Slett hilsenen
  </VdButton>
  <VdDialog
    v-model:open="open"
    title="Slette hilsenen?"
    tone="danger"
    size="s"
  >
    <VdText>Opptaket blir borte for godt. De som ringer deg, hører standardhilsenen til du spiller inn en ny.</VdText>
    <template #actions>
      <VdButton
        autofocus
        @click="open = false"
      >
        Avbryt
      </VdButton>
      <VdButton
        variant="danger"
        @click="open = false"
      >
        Slett
      </VdButton>
    </template>
  </VdDialog>
</template>
