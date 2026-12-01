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
  /** Moves focus to the heading of the card. */
  focusCard: () => card.value?.focus(),
  /** Moves focus to the pay button, when there is one. */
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
    <dl class="invoice-details">
      <div class="invoice-details__row">
        <dt>Beløp</dt>
        <dd>
          <VdText weight="bold">
            {{ invoice.amount }}
          </VdText>
        </dd>
      </div>
      <div class="invoice-details__row">
        <dt>Forfallsdato</dt>
        <dd>{{ invoice.dueDate }}</dd>
      </div>
      <div class="invoice-details__row">
        <dt>Status</dt>
        <dd>
          <VdText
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
        :variant="invoice.status === 'overdue' ? 'primary' : 'secondary'"
        @click="emit('pay', invoice)"
      >
        Betal faktura {{ invoice.number }}
      </VdButton>
    </template>
  </VdCard>
</template>

<style scoped>
.invoice-details {
  display: grid;
  gap: var(--vd-space-xs);
  margin: 0;
}

.invoice-details__row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--vd-space-s);
}

.invoice-details dt {
  min-width: calc(var(--vd-space-3xl) * 2);
  color: var(--vd-color-text-subtle);
}

.invoice-details dd {
  margin: 0;
  color: var(--vd-color-text-default);
}
</style>
