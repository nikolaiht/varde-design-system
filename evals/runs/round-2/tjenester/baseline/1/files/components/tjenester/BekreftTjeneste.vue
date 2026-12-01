<script setup lang="ts">
import type { Service } from '~/data/tjenester'

defineProps<{
  service: Service
}>()

const open = defineModel<boolean>('open', { default: false })

const emit = defineEmits<{
  /** The customer chose to turn the service on. */
  confirm: []
  /** The dialog closed, whichever way it was closed. */
  close: []
}>()
</script>

<template>
  <VdDialog
    v-model:open="open"
    :title="`Slå på ${service.name}?`"
    size="s"
    @close="emit('close')"
  >
    <VdStack gap="s">
      <VdText>{{ service.name }} koster {{ service.pricePerMonth }} kr/md.</VdText>
      <VdText>Beløpet kommer på fakturaen fra og med neste måned.</VdText>
    </VdStack>
    <template #actions>
      <VdButton
        variant="secondary"
        autofocus
        @click="open = false"
      >
        Avbryt
      </VdButton>
      <VdButton
        variant="primary"
        @click="emit('confirm')"
      >
        Slå på
      </VdButton>
    </template>
  </VdDialog>
</template>
