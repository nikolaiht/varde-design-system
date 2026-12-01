<script setup lang="ts">
import { VdButton, VdCard, VdStack, VdText } from '@varde/vue'
import type { Invoice, InvoiceStatus } from '~/data/faktura-liste'

// One invoice, as an item of the list of invoices: what it is for, when it is due, its status,
// and a button that pays it for as long as it is not paid.

const { invoice } = defineProps<{ invoice: Invoice }>()

const emit = defineEmits<{
  /** The customer asked to pay the invoice. */
  pay: []
}>()

const STATUS: Record<InvoiceStatus, { label: string; tone: 'success' | 'default' | 'danger' }> = {
  paid: { label: 'Betalt', tone: 'success' },
  unpaid: { label: 'Ubetalt', tone: 'default' },
  overdue: { label: 'Forfalt', tone: 'danger' },
}

const card = useTemplateRef<InstanceType<typeof VdCard>>('card')

// When the invoice is paid, the button that paid it is gone, and the focus it was given back
// with it. Focus is moved to the card of the invoice, so a screen reader reads which invoice
// it was, and the Tab key goes on from there.
watch(
  () => invoice.status,
  async (status) => {
    if (status !== 'paid') return
    await nextTick()
    card.value?.focus()
  },
)
</script>

<template>
  <VdCard
    ref="card"
    as="li"
    :heading="`Faktura ${invoice.number}`"
    :heading-level="2"
  >
    <VdStack gap="xs">
      <VdText>Beløp: {{ invoice.amount }}</VdText>
      <VdText>Forfallsdato: {{ invoice.dueDate }}</VdText>
      <VdText>
        Status:
        <VdText
          as="strong"
          :tone="STATUS[invoice.status].tone"
        >
          {{ STATUS[invoice.status].label }}
        </VdText>
      </VdText>
    </VdStack>
    <template
      v-if="invoice.status !== 'paid'"
      #footer
    >
      <VdButton @click="emit('pay')">
        Betal faktura {{ invoice.number }}
      </VdButton>
    </template>
  </VdCard>
</template>
