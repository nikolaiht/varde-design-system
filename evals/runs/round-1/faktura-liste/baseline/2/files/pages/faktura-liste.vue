<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { getInvoices, payInvoice } from '~/data/faktura-liste'
import type { Invoice } from '~/data/faktura-liste'
import InvoiceCard from '~/components/faktura-liste/InvoiceCard.vue'

useHead({ title: 'Dine fakturaer' })

const scenario = useScenario()

const { data } = await useAsyncData(`faktura-liste-${scenario}`, () => getInvoices(scenario), {
  default: () => [] as Invoice[],
})

/** The invoices the customer has paid while the screen is open. `payInvoice` does not keep them. */
const paidNow = ref<Set<string>>(new Set())

const invoices = computed<Invoice[]>(() =>
  data.value.map((invoice) =>
    paidNow.value.has(invoice.number) ? { ...invoice, status: 'paid' } : invoice,
  ),
)

const overdueCount = computed(() => invoices.value.filter((invoice) => invoice.status === 'overdue').length)
const overdueTitle = computed(() =>
  overdueCount.value === 1 ? 'Du har 1 forfalt faktura' : `Du har ${overdueCount.value} forfalte fakturaer`,
)

// The cards, so focus can be moved to one of them.
const cards = new Map<string, InstanceType<typeof InvoiceCard>>()
function setCard(number: string, card: unknown) {
  if (card) cards.set(number, card as InstanceType<typeof InvoiceCard>)
  else cards.delete(number)
}

// The question asked before an invoice is paid.
const pending = ref<Invoice | null>(null)
const dialogOpen = ref(false)
const paying = ref<string | null>(null)

// What the customer is told after a payment. The alerts stay mounted so they are announced.
const successMessage = ref('')
const errorMessage = ref('')
const successOpen = ref(false)
const errorOpen = ref(false)

function askToPay(invoice: Invoice) {
  pending.value = invoice
  dialogOpen.value = true
}

async function cancel() {
  const invoice = pending.value
  if (!invoice) return
  dialogOpen.value = false
  pending.value = null
  await nextTick()
  cards.get(invoice.number)?.focusPayButton()
}

async function confirm() {
  const invoice = pending.value
  if (!invoice) return
  dialogOpen.value = false
  pending.value = null
  successOpen.value = false
  errorOpen.value = false
  paying.value = invoice.number
  await nextTick()
  cards.get(invoice.number)?.focusPayButton()

  const result = await payInvoice(invoice.number, scenario)
  paying.value = null

  if (result.ok) {
    paidNow.value = new Set([...paidNow.value, invoice.number])
    successMessage.value = `Takk! Vi har mottatt betalingen for faktura ${invoice.number}.`
    successOpen.value = true
    await nextTick()
    cards.get(invoice.number)?.focus()
  }
  else {
    errorMessage.value = result.message
    errorOpen.value = true
    await nextTick()
    cards.get(invoice.number)?.focusPayButton()
  }
}
</script>

<template>
  <div class="faktura-liste">
    <VdStack gap="l">
      <VdHeading :level="1">
        Dine fakturaer
      </VdHeading>

      <VdText
        v-if="invoices.length === 0"
        as="p"
      >
        Du har ikke fått noen fakturaer ennå.
      </VdText>

      <template v-else>
        <VdAlert
          v-if="overdueCount > 0"
          tone="warning"
          :title="overdueTitle"
        >
          Betal så snart du kan, så slipper du gebyr for purring.
        </VdAlert>

        <VdAlert
          tone="success"
          announce="polite"
          :open="successOpen"
        >
          {{ successMessage }}
        </VdAlert>

        <VdAlert
          tone="danger"
          announce="assertive"
          :open="errorOpen"
        >
          {{ errorMessage }}
        </VdAlert>

        <VdStack
          as="ul"
          gap="m"
          class="faktura-liste__list"
        >
          <InvoiceCard
            v-for="invoice in invoices"
            :key="invoice.number"
            :ref="(card) => setCard(invoice.number, card)"
            :invoice="invoice"
            :paying="paying === invoice.number"
            @pay="askToPay"
          />
        </VdStack>
      </template>
    </VdStack>

    <VdDialog
      v-if="pending"
      :open="dialogOpen"
      :title="`Betale faktura ${pending.number}?`"
      size="s"
      @close="cancel"
    >
      <VdText as="p">
        Vi trekker {{ pending.amount }} fra betalingskortet du har registrert hos oss.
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
          Betal {{ pending.amount }}
        </VdButton>
      </template>
    </VdDialog>
  </div>
</template>

<style scoped>
.faktura-liste {
  max-inline-size: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-xl) var(--vd-space-m);
}

.faktura-liste__list {
  margin: 0;
  padding: 0;
  list-style: none;
}
</style>
