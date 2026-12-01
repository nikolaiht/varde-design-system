<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import type { Invoice, InvoiceStatus } from '~/data/faktura-liste'

const props = defineProps<{
  invoice: Invoice
}>()

const emit = defineEmits<{
  pay: [invoice: Invoice]
}>()

const STATUS_TEXT: Record<InvoiceStatus, string> = {
  paid: 'Betalt',
  unpaid: 'Ubetalt',
  overdue: 'Forfalt',
}

const STATUS_TONE: Record<InvoiceStatus, 'success' | 'default' | 'danger'> = {
  paid: 'success',
  unpaid: 'default',
  overdue: 'danger',
}

const statusText = computed(() => STATUS_TEXT[props.invoice.status])
const statusTone = computed(() => STATUS_TONE[props.invoice.status])

const card = useTemplateRef('card')
const payButton = useTemplateRef('payButton')

defineExpose({
  /** Moves focus to the heading of the invoice. */
  focusInvoice: () => card.value?.focus(),
  /** Moves focus to the button that pays the invoice, if there is one. */
  focusPayButton: () => payButton.value?.focus(),
})
</script>

<template>
  <VdCard
    ref="card"
    as="li"
    :heading="`Faktura ${invoice.number}`"
    :heading-level="2"
  >
    <VdStack gap="xs">
      <VdText as="p">
        Beløp: <VdText
          as="strong"
          weight="bold"
        >
          {{ invoice.amount }}
        </VdText>
      </VdText>
      <VdText as="p">
        Forfallsdato: {{ invoice.dueDate }}
      </VdText>
      <VdText as="p">
        Status: <VdText
          as="strong"
          weight="bold"
          :tone="statusTone"
        >
          {{ statusText }}
        </VdText>
      </VdText>
    </VdStack>
    <template
      v-if="invoice.status !== 'paid'"
      #footer
    >
      <VdButton
        ref="payButton"
        :variant="invoice.status === 'overdue' ? 'primary' : 'secondary'"
        @click="emit('pay', invoice)"
      >
        Betal faktura {{ invoice.number }}
      </VdButton>
    </template>
  </VdCard>
</template>
