<script setup lang="ts">
import { VdAlert, VdButton, VdDialog, VdHeading, VdStack, VdText } from '@varde/vue'
import { computed, nextTick, ref } from 'vue'
import { getInvoices, payInvoice, type Invoice, type InvoiceStatus } from '~/data/faktura-liste'

const scenario = useScenario()

const { data } = await useAsyncData(`faktura-liste-${scenario}`, () => getInvoices(scenario))

/** The invoices paid while the screen is open. `payInvoice` keeps nothing, so the screen does. */
const paidNumbers = ref<string[]>([])

const invoices = computed<Invoice[]>(() =>
  (data.value ?? []).map((invoice) =>
    paidNumbers.value.includes(invoice.number) ? { ...invoice, status: 'paid' } : invoice,
  ),
)

const overdueCount = computed(() => invoices.value.filter((invoice) => invoice.status === 'overdue').length)
const overdueTitle = computed(() =>
  overdueCount.value === 1 ? 'Du har 1 forfalt faktura' : `Du har ${overdueCount.value} forfalte fakturaer`,
)

const STATUS_TEXT: Record<InvoiceStatus, string> = { paid: 'Betalt', unpaid: 'Ubetalt', overdue: 'Forfalt' }
const STATUS_TONE: Record<InvoiceStatus, 'success' | 'danger' | 'default'> = {
  paid: 'success',
  unpaid: 'default',
  overdue: 'danger',
}

// Focus targets for each invoice: its pay button and the cell that names it.
const payButtons = new Map<string, { focus: () => void }>()
const rowHeaders = new Map<string, HTMLElement>()

function setPayButton(number: string, el: unknown): void {
  if (el) payButtons.set(number, el as { focus: () => void })
  else payButtons.delete(number)
}
function setRowHeader(number: string, el: unknown): void {
  if (el instanceof HTMLElement) rowHeaders.set(number, el)
  else rowHeaders.delete(number)
}

// The confirmation question.
const pending = ref<Invoice | null>(null)
const dialogOpen = ref(false)
let confirmed = false

// The result of a payment.
const paying = ref<string | null>(null)
const successMessage = ref('')
const errorMessage = ref('')

async function askToPay(invoice: Invoice): Promise<void> {
  confirmed = false
  pending.value = invoice
  await nextTick()
  dialogOpen.value = true
}

function cancel(): void {
  dialogOpen.value = false
}

function confirmPayment(): void {
  confirmed = true
  dialogOpen.value = false
}

// Every way of closing ends here. Only the confirm button pays; any other close is a no.
// The payment starts once the dialog is closed, so its own return of focus is done before
// focus is moved to the paid invoice.
async function onDialogClose(): Promise<void> {
  const invoice = pending.value
  pending.value = null
  if (!invoice) return
  if (confirmed) {
    confirmed = false
    await pay(invoice)
  }
  else {
    await nextTick()
    payButtons.get(invoice.number)?.focus()
  }
}

async function pay(invoice: Invoice): Promise<void> {
  successMessage.value = ''
  errorMessage.value = ''
  paying.value = invoice.number
  const result = await payInvoice(invoice.number, scenario)
  paying.value = null

  if (result.ok) {
    paidNumbers.value = [...paidNumbers.value, invoice.number]
    successMessage.value = `Takk! Vi har mottatt betalingen for faktura ${invoice.number}.`
    await nextTick()
    rowHeaders.get(invoice.number)?.focus()
  }
  else {
    errorMessage.value = result.message
    await nextTick()
    payButtons.get(invoice.number)?.focus()
  }
}
</script>

<template>
  <main class="page">
    <VdStack gap="xl">
      <VdHeading :level="1">
        Dine fakturaer
      </VdHeading>

      <VdText v-if="invoices.length === 0">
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
          :open="successMessage !== ''"
        >
          {{ successMessage }}
        </VdAlert>

        <VdAlert
          tone="danger"
          announce="assertive"
          :open="errorMessage !== ''"
        >
          {{ errorMessage }}
        </VdAlert>

        <div class="table-wrap">
          <table
            class="invoices"
            aria-label="Fakturaer"
          >
            <thead>
              <tr>
                <th scope="col">
                  Fakturanummer
                </th>
                <th scope="col">
                  Beløp
                </th>
                <th scope="col">
                  Forfallsdato
                </th>
                <th scope="col">
                  Status
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="invoice in invoices"
                :key="invoice.number"
              >
                <th
                  :ref="(el) => setRowHeader(invoice.number, el)"
                  scope="row"
                  tabindex="-1"
                  class="row-header"
                >
                  {{ invoice.number }}
                </th>
                <td>{{ invoice.amount }}</td>
                <td>{{ invoice.dueDate }}</td>
                <td>
                  <VdStack
                    direction="horizontal"
                    gap="m"
                    align="center"
                    justify="between"
                    wrap
                  >
                    <VdText
                      as="span"
                      :tone="STATUS_TONE[invoice.status]"
                      weight="medium"
                    >
                      {{ STATUS_TEXT[invoice.status] }}
                    </VdText>
                    <VdButton
                      v-if="invoice.status !== 'paid'"
                      :ref="(el) => setPayButton(invoice.number, el)"
                      :variant="invoice.status === 'overdue' ? 'primary' : 'secondary'"
                      :loading="paying === invoice.number"
                      loading-label="Betaler"
                      @click="askToPay(invoice)"
                    >
                      Betal faktura {{ invoice.number }}
                    </VdButton>
                  </VdStack>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>
    </VdStack>

    <VdDialog
      v-if="pending"
      v-model:open="dialogOpen"
      :title="`Betale faktura ${pending.number}?`"
      size="s"
      @close="onDialogClose"
    >
      <VdText>Vi trekker {{ pending.amount }} fra betalingskortet du har registrert hos oss.</VdText>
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
          Betal {{ pending.amount }}
        </VdButton>
      </template>
    </VdDialog>
  </main>
</template>

<style scoped>
.page {
  max-inline-size: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-xl) var(--vd-space-m);
}

.table-wrap {
  overflow-x: auto;
}

.invoices {
  inline-size: 100%;
  border-collapse: collapse;
}

.invoices th,
.invoices td {
  padding: var(--vd-space-s) var(--vd-space-m);
  border-block-end: var(--vd-border-width-default) solid var(--vd-color-border-default);
  text-align: start;
  vertical-align: middle;
}

.invoices thead th {
  font-weight: var(--vd-font-weight-bold);
  border-block-end-color: var(--vd-color-border-strong);
}

.row-header {
  font-weight: var(--vd-font-weight-medium);
}

.row-header:focus-visible,
.row-header:focus {
  outline: var(--vd-focus-ring-width) solid var(--vd-color-border-focus);
  outline-offset: calc(var(--vd-focus-ring-offset) * -1);
}
</style>
