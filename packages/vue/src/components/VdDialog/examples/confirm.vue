<script setup lang="ts">
import { VdButton, VdDialog, VdText } from '@varde/vue'
import { ref } from 'vue'

const open = ref(false)
</script>

<template>
  <VdButton @click="open = true">
    Viderekoble anrop
  </VdButton>
  <VdDialog
    v-model:open="open"
    title="Viderekoble alle anrop?"
    size="s"
  >
    <VdText>Alle som ringer deg, kommer til jobbnummeret ditt. Mobilen ringer ikke før du slår av viderekoblingen igjen.</VdText>
    <template #actions>
      <VdButton
        autofocus
        @click="open = false"
      >
        Avbryt
      </VdButton>
      <VdButton
        variant="primary"
        @click="open = false"
      >
        Viderekoble
      </VdButton>
    </template>
  </VdDialog>
</template>
