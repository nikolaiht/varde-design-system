<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import type { Invoice, InvoiceStatus } from '~/data/faktura-liste'

const props = defineProps<{
  invoice: Invoice
  /** Whether a payment of this invoice is under way. */
  paying?: boolean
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
  focus: () => card.value?.focus(),
  /** Moves focus to the button that pays the invoice, or to the heading when there is none. */
  focusPayButton: () => {
    if (payButton.value) payButton.value.focus()
    else card.value?.focus()
  },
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
        <dt>
          <VdText tone="subtle">
            Beløp
          </VdText>
        </dt>
        <dd>
          <VdText weight="bold">
            {{ invoice.amount }}
          </VdText>
        </dd>
      </div>
      <div class="invoice-card__row">
        <dt>
          <VdText tone="subtle">
            Forfallsdato
          </VdText>
        </dt>
        <dd>
          <VdText>{{ invoice.dueDate }}</VdText>
        </dd>
      </div>
      <div class="invoice-card__row">
        <dt>
          <VdText tone="subtle">
            Status
          </VdText>
        </dt>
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
        :loading="paying"
        loading-label="Betaler"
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
  gap: var(--vd-space-xs);
  margin: 0;
}

.invoice-card__row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--vd-space-s);
}

.invoice-card__row dt {
  min-inline-size: 8em;
}

.invoice-card__row dd {
  margin: 0;
}
</style>
