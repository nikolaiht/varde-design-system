<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import InvoiceCard from '~/components/faktura-liste/InvoiceCard.vue'
import { getInvoices, payInvoice, type Invoice } from '~/data/faktura-liste'

useHead({ title: 'Dine fakturaer' })

const scenario = useScenario()

const { data } = await useAsyncData(`faktura-liste-${scenario}`, () => getInvoices(scenario))

/** The invoices the customer has paid while the screen is open. `payInvoice` does not keep them. */
const paidNumbers = ref(new Set<string>())

const invoices = computed<Invoice[]>(() =>
  (data.value ?? []).map((invoice) =>
    paidNumbers.value.has(invoice.number) ? { ...invoice, status: 'paid' } : invoice,
  ),
)

const overdueCount = computed(() => invoices.value.filter((invoice) => invoice.status === 'overdue').length)
const overdueTitle = computed(() =>
  overdueCount.value === 1 ? 'Du har 1 forfalt faktura' : `Du har ${overdueCount.value} forfalte fakturaer`,
)

// The cards, by invoice number, so focus can be moved to them.
const cards = new Map<string, InstanceType<typeof InvoiceCard>>()
function setCard(number: string, card: unknown) {
  if (card) cards.set(number, card as InstanceType<typeof InvoiceCard>)
  else cards.delete(number)
}

// The confirmation dialog. `pending` keeps the last invoice asked about, so the dialog has a title
// while it is closed; `dialogOpen` is whether it is shown.
const pending = ref<Invoice | null>(null)
const dialogOpen = ref(false)
let confirming = false

function askToPay(invoice: Invoice) {
  pending.value = invoice
  confirming = false
  dialogOpen.value = true
}

async function cancel() {
  if (confirming) return
  const invoice = pending.value
  dialogOpen.value = false
  if (invoice === null) return
  await nextTick()
  cards.get(invoice.number)?.focusPayButton()
}

function onDialogOpenChange(open: boolean) {
  if (open) {
    dialogOpen.value = true
    return
  }
  if (dialogOpen.value) void cancel()
}

// The messages after a payment. They stay mounted so that screen readers announce them.
const successOpen = ref(false)
const successMessage = ref('')
const errorOpen = ref(false)
const errorMessage = ref('')

async function confirm() {
  const invoice = pending.value
  if (invoice === null) return
  confirming = true
  dialogOpen.value = false
  successOpen.value = false
  errorOpen.value = false
  await nextTick()

  const result = await payInvoice(invoice.number, scenario)

  if (result.ok) {
    paidNumbers.value = new Set(paidNumbers.value).add(invoice.number)
    successMessage.value = `Takk! Vi har mottatt betalingen for faktura ${invoice.number}.`
    successOpen.value = true
    await nextTick()
    cards.get(invoice.number)?.focusCard()
  }
  else {
    errorMessage.value = result.message
    errorOpen.value = true
    await nextTick()
    cards.get(invoice.number)?.focusPayButton()
  }
  confirming = false
}
</script>

<template>
  <VdStack
    gap="l"
    class="invoices-page"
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
        class="invoices-page__list"
      >
        <InvoiceCard
          v-for="invoice in invoices"
          :key="invoice.number"
          :ref="(card) => setCard(invoice.number, card)"
          :invoice="invoice"
          @pay="askToPay"
        />
      </VdStack>

      <VdDialog
        :open="dialogOpen"
        :title="pending ? `Betale faktura ${pending.number}?` : 'Betale faktura?'"
        size="s"
        @update:open="onDialogOpenChange"
      >
        <VdText as="p">
          Vi trekker {{ pending?.amount }} fra betalingskortet du har registrert hos oss.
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
            Betal {{ pending?.amount }}
          </VdButton>
        </template>
      </VdDialog>
    </template>
  </VdStack>
</template>

<style scoped>
.invoices-page {
  max-width: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-xl) var(--vd-space-m);
}

.invoices-page__list {
  margin: 0;
  padding: 0;
  list-style: none;
}
</style>
