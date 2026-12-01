<script setup lang="ts">
import type { Service } from '~/data/tjenester'

defineOptions({ name: 'TjenesterBekreftelse' })

const props = defineProps<{
  /** The service that costs money and that the customer is about to turn on. */
  service: Service
}>()

const emit = defineEmits<{
  /** The customer answered «Avbryt», or closed the question. */
  cancel: []
  /** The customer answered «Slå på». */
  confirm: []
}>()

const open = ref(true)
let answered = false

function cancel() {
  if (answered) return
  answered = true
  emit('cancel')
}

function confirm() {
  if (answered) return
  answered = true
  emit('confirm')
}
</script>

<template>
  <VdDialog
    v-model:open="open"
    :title="`Slå på ${props.service.name}?`"
    size="s"
    @close="cancel"
  >
    <VdStack gap="s">
      <VdText>{{ props.service.name }} koster {{ props.service.pricePerMonth }} kr/md.</VdText>
      <VdText>Beløpet kommer på fakturaen fra og med neste måned.</VdText>
    </VdStack>
    <template #actions>
      <VdButton
        variant="secondary"
        autofocus
        @click="cancel"
      >
        Avbryt
      </VdButton>
      <VdButton
        variant="primary"
        @click="confirm"
      >
        Slå på
      </VdButton>
    </template>
  </VdDialog>
</template>
