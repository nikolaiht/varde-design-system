<script setup lang="ts">
import { VdAlert, VdButton, VdDialog, VdHeading, VdStack, VdText } from '@varde/vue'
import { computed, nextTick, ref } from 'vue'
import { getInvoices, payInvoice } from '~/data/faktura-liste'
import type { Invoice, InvoiceStatus } from '~/data/faktura-liste'

const scenario = useScenario()
const invoices = ref<Invoice[]>(await getInvoices(scenario))

// payInvoice keeps nothing, so the page keeps track of what the customer has paid while it is open.
const paidNumbers = ref<Set<string>>(new Set())

function statusOf(invoice: Invoice): InvoiceStatus {
  return paidNumbers.value.has(invoice.number) ? 'paid' : invoice.status
}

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

const overdueCount = computed(() => invoices.value.filter((invoice) => statusOf(invoice) === 'overdue').length)
const overdueTitle = computed(() =>
  overdueCount.value === 1 ? 'Du har 1 forfalt faktura' : `Du har ${overdueCount.value} forfalte fakturaer`,
)

// The confirmation question. The selected invoice stays set after the dialog closes, so its title
// does not change while it closes.
const dialogOpen = ref(false)
const selected = ref<Invoice | null>(null)
const confirmed = ref(false)
const payingNumber = ref<string | null>(null)

function askToPay(invoice: Invoice): void {
  selected.value = invoice
  confirmed.value = false
  dialogOpen.value = true
}

function cancel(): void {
  confirmed.value = false
  dialogOpen.value = false
}

function confirm(): void {
  confirmed.value = true
  dialogOpen.value = false
}

// Feedback after a payment. Both alerts are always in the page and shown with `open`, so they are announced.
const successOpen = ref(false)
const successNumber = ref('')
const errorOpen = ref(false)
const errorMessage = ref('')

const rowHeaders = new Map<string, HTMLElement>()
function setRowHeader(number: string, element: unknown): void {
  if (element instanceof HTMLElement) rowHeaders.set(number, element)
  else rowHeaders.delete(number)
}

// The payment is made once the dialog has closed and has given focus back to the button.
async function onDialogClose(): Promise<void> {
  if (!confirmed.value || selected.value === null) return
  confirmed.value = false
  const invoice = selected.value

  successOpen.value = false
  errorOpen.value = false
  payingNumber.value = invoice.number
  const result = await payInvoice(invoice.number, scenario)
  payingNumber.value = null
  await nextTick()

  if (result.ok) {
    paidNumbers.value = new Set(paidNumbers.value).add(invoice.number)
    successNumber.value = invoice.number
    successOpen.value = true
    await nextTick()
    // The button is gone with the payment: focus moves to the invoice that was paid.
    rowHeaders.get(invoice.number)?.focus()
  }
  else {
    errorMessage.value = result.message
    errorOpen.value = true
  }
}
</script>

<template>
  <main class="faktura-liste">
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
          :open="successOpen"
        >
          Takk! Vi har mottatt betalingen for faktura {{ successNumber }}.
        </VdAlert>

        <VdAlert
          tone="danger"
          announce="assertive"
          :open="errorOpen"
        >
          {{ errorMessage }}
        </VdAlert>

        <div
          class="faktura-liste__scroll"
          role="region"
          aria-label="Fakturaer"
          tabindex="0"
        >
          <table class="faktura-liste__table">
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
                <th scope="col">
                  Betaling
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="invoice in invoices"
                :key="invoice.number"
              >
                <th
                  :ref="(element) => setRowHeader(invoice.number, element)"
                  scope="row"
                  tabindex="-1"
                  class="faktura-liste__number"
                >
                  {{ invoice.number }}
                </th>
                <td>{{ invoice.amount }}</td>
                <td>{{ invoice.dueDate }}</td>
                <td>
                  <VdText
                    as="span"
                    :tone="STATUS_TONE[statusOf(invoice)]"
                    weight="medium"
                  >
                    {{ STATUS_TEXT[statusOf(invoice)] }}
                  </VdText>
                </td>
                <td>
                  <VdButton
                    v-if="statusOf(invoice) !== 'paid'"
                    :variant="statusOf(invoice) === 'overdue' ? 'primary' : 'secondary'"
                    :loading="payingNumber === invoice.number"
                    loading-label="Betaler"
                    @click="askToPay(invoice)"
                  >
                    Betal faktura {{ invoice.number }}
                  </VdButton>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <VdDialog
          v-model:open="dialogOpen"
          :title="`Betale faktura ${selected?.number ?? ''}?`"
          size="s"
          @close="onDialogClose"
        >
          <VdText>Vi trekker {{ selected?.amount }} fra betalingskortet du har registrert hos oss.</VdText>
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
              Betal {{ selected?.amount }}
            </VdButton>
          </template>
        </VdDialog>
      </template>
    </VdStack>
  </main>
</template>

<style scoped>
.faktura-liste {
  max-inline-size: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-xl) var(--vd-space-m);
}

.faktura-liste__scroll {
  overflow-x: auto;
}

.faktura-liste__scroll:focus-visible,
.faktura-liste__number:focus-visible {
  outline: var(--vd-focus-ring-width) solid var(--vd-color-border-focus);
  outline-offset: var(--vd-focus-ring-offset);
}

.faktura-liste__table {
  inline-size: 100%;
  border-collapse: collapse;
  color: var(--vd-color-text-default);
}

.faktura-liste__table th,
.faktura-liste__table td {
  padding: var(--vd-space-s) var(--vd-space-m) var(--vd-space-s) 0;
  border-block-end: var(--vd-border-width-default) solid var(--vd-color-border-default);
  text-align: start;
  vertical-align: middle;
}

.faktura-liste__table thead th {
  color: var(--vd-color-text-subtle);
  font-weight: var(--vd-font-weight-medium);
}

.faktura-liste__number {
  font-weight: var(--vd-font-weight-regular);
}
</style>
