<script setup lang="ts">
import type { Service } from '~/data/tjenester'

defineOptions({ name: 'TjenesterBekreftelse' })

defineProps<{
  /** Tjenesten som koster penger, og som kunden prøver å slå på. */
  service: Service
}>()

const emit = defineEmits<{
  /** Kunden avbryter: med «Avbryt», lukkeknappen eller Escape. */
  cancel: []
  /** Kunden vil slå på tjenesten. */
  confirm: []
}>()

function onOpen(open: boolean) {
  if (!open) emit('cancel')
}
</script>

<template>
  <VdDialog
    :open="true"
    :title="`Slå på ${service.name}?`"
    size="s"
    @update:open="onOpen"
  >
    <VdText>
      {{ service.name }} koster {{ service.pricePerMonth }} kr/md.
      Beløpet kommer på fakturaen fra og med neste måned.
    </VdText>
    <template #actions>
      <VdButton
        variant="secondary"
        autofocus
        @click="emit('cancel')"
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
