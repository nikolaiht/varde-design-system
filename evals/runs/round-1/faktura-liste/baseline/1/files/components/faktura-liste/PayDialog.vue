<script setup lang="ts">
import { ref } from 'vue'
import type { Invoice } from '~/data/faktura-liste'

defineProps<{
  invoice: Invoice
}>()

const emit = defineEmits<{
  /** The customer closed the question without paying: with «Avbryt», the close button or Escape. */
  cancel: []
  /** The customer answered that the invoice is to be paid. */
  confirm: []
}>()

// The dialog is mounted when the customer asks to pay, and opens at once.
const open = ref(true)
let confirmed = false

function confirm() {
  confirmed = true
  open.value = false
}

function cancel() {
  open.value = false
}

// Every way of closing the dialog ends here, after the native dialog has closed.
function onClose() {
  if (confirmed) emit('confirm')
  else emit('cancel')
}
</script>

<template>
  <VdDialog
    v-model:open="open"
    :title="`Betale faktura ${invoice.number}?`"
    size="s"
    @close="onClose"
  >
    <VdText>
      Vi trekker {{ invoice.amount }} fra betalingskortet du har registrert hos oss.
    </VdText>
    <template #actions>
      <VdButton
        autofocus
        @click="cancel"
      >
        Avbryt
      </VdButton>
      <VdButton
        variant="primary"
        @click="confirm"
      >
        Betal {{ invoice.amount }}
      </VdButton>
    </template>
  </VdDialog>
</template>
