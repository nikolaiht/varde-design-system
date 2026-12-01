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
  /** Moves focus to the heading of the invoice, for when its pay button is gone. */
  focusHeading: () => card.value?.focus(),
  /** Moves focus to the pay button, for when the question about paying is closed. */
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
    <dl class="invoice-card__details">
      <div class="invoice-card__row">
        <dt>Beløp</dt>
        <dd>{{ invoice.amount }}</dd>
      </div>
      <div class="invoice-card__row">
        <dt>Forfallsdato</dt>
        <dd>{{ invoice.dueDate }}</dd>
      </div>
      <div class="invoice-card__row">
        <dt>Status</dt>
        <dd>
          <VdText
            as="span"
            :tone="statusTone"
            weight="bold"
          >
            {{ statusText }}
          </VdText>
        </dd>
      </div>
    </dl>
    <template
      v-if="invoice.status !== 'paid'"
      #footer
    >
      <VdButton
        ref="payButton"
        @click="emit('pay', invoice)"
      >
        Betal faktura {{ invoice.number }}
      </VdButton>
    </template>
  </VdCard>
</template>

<style scoped>
.invoice-card__details {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: var(--vd-space-xs) var(--vd-space-l);
  margin: 0;
}

.invoice-card__row {
  display: contents;
}

.invoice-card__row dt {
  color: var(--vd-color-text-subtle);
}

.invoice-card__row dd {
  margin: 0;
  font-weight: var(--vd-font-weight-medium);
}
</style>
