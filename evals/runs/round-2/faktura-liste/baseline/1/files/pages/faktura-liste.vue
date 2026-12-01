<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import FakturaKort from '~/components/faktura-liste/FakturaKort.vue'
import { getInvoices, payInvoice, type Invoice } from '~/data/faktura-liste'

useHead({ title: 'Dine fakturaer' })

const scenario = useScenario()

const { data } = await useAsyncData(`faktura-liste-${scenario}`, () => getInvoices(scenario))

/** The invoices the customer has paid while the screen is open. `getInvoices` does not remember them. */
const paidNumbers = ref<Set<string>>(new Set())

const invoices = computed<Invoice[]>(() =>
  (data.value ?? []).map((invoice) =>
    paidNumbers.value.has(invoice.number) ? { ...invoice, status: 'paid' } : invoice,
  ),
)

const overdueCount = computed(() => invoices.value.filter((invoice) => invoice.status === 'overdue').length)
const overdueTitle = computed(() =>
  overdueCount.value === 1 ? 'Du har 1 forfalt faktura' : `Du har ${overdueCount.value} forfalte fakturaer`,
)

/** The cards, by invoice number, so focus can be moved to an invoice or its button. */
const cards = new Map<string, InstanceType<typeof FakturaKort>>()
function setCard(number: string, card: unknown) {
  if (card) cards.set(number, card as InstanceType<typeof FakturaKort>)
  else cards.delete(number)
}

// The confirmation
const selected = ref<Invoice | null>(null)
const dialogOpen = ref(false)

function askToPay(invoice: Invoice) {
  selected.value = invoice
  dialogOpen.value = true
}

/** The dialog was closed without paying: with «Avbryt», the close button or Escape. */
function onDialogClose() {
  const invoice = selected.value
  if (invoice === null) return
  selected.value = null
  dialogOpen.value = false
  void nextTick(() => cards.get(invoice.number)?.focusPayButton())
}

function cancel() {
  dialogOpen.value = false
}

// The result of a payment
const result = ref<{ tone: 'success' | 'danger'; message: string } | null>(null)
const successOpen = ref(false)
const errorOpen = ref(false)

async function showResult(tone: 'success' | 'danger', message: string) {
  successOpen.value = false
  errorOpen.value = false
  await nextTick()
  result.value = { tone, message }
  if (tone === 'success') successOpen.value = true
  else errorOpen.value = true
}

async function confirmPayment() {
  const invoice = selected.value
  if (invoice === null) return
  // Removing the invoice first means the close event of the dialog is not taken as a cancel.
  selected.value = null
  dialogOpen.value = false

  const answer = await payInvoice(invoice.number, scenario)
  if (answer.ok) {
    paidNumbers.value = new Set(paidNumbers.value).add(invoice.number)
    await showResult('success', `Takk! Vi har mottatt betalingen for faktura ${invoice.number}.`)
    await nextTick()
    cards.get(invoice.number)?.focusInvoice()
  }
  else {
    await showResult('danger', answer.message)
    await nextTick()
    cards.get(invoice.number)?.focusPayButton()
  }
}
</script>

<template>
  <VdStack
    gap="l"
    class="faktura-liste"
  >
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

      <div>
        <VdAlert
          tone="success"
          announce="polite"
          :open="successOpen"
        >
          {{ result?.tone === 'success' ? result.message : '' }}
        </VdAlert>
        <VdAlert
          tone="danger"
          announce="assertive"
          :open="errorOpen"
        >
          {{ result?.tone === 'danger' ? result.message : '' }}
        </VdAlert>
      </div>

      <VdStack
        as="ul"
        gap="m"
        class="faktura-liste__list"
      >
        <FakturaKort
          v-for="invoice in invoices"
          :key="invoice.number"
          :ref="(card) => setCard(invoice.number, card)"
          :invoice="invoice"
          @pay="askToPay"
        />
      </VdStack>
    </template>

    <VdDialog
      v-if="selected"
      v-model:open="dialogOpen"
      :title="`Betale faktura ${selected.number}?`"
      size="s"
      @close="onDialogClose"
    >
      <VdText as="p">
        Vi trekker {{ selected.amount }} fra betalingskortet du har registrert hos oss.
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
          @click="confirmPayment"
        >
          Betal {{ selected.amount }}
        </VdButton>
      </template>
    </VdDialog>
  </VdStack>
</template>

<style scoped>
.faktura-liste {
  max-inline-size: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-l) var(--vd-space-m);
}

.faktura-liste__list {
  list-style: none;
  margin: 0;
  padding: 0;
}
</style>
