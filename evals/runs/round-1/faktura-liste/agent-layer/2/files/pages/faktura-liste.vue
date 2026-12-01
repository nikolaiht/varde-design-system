<script setup lang="ts">
import { VdAlert, VdButton, VdDialog, VdHeading, VdStack, VdText } from '@varde/vue'
import { computed, nextTick, ref } from 'vue'
import { getInvoices, payInvoice } from '~/data/faktura-liste'
import type { Invoice, InvoiceStatus } from '~/data/faktura-liste'

const scenario = useScenario()
const invoices = ref<Invoice[]>(await getInvoices(scenario))

/** The invoices paid while the screen is open. `payInvoice` keeps no record of them. */
const paidNumbers = ref<string[]>([])

function statusOf(invoice: Invoice): InvoiceStatus {
  return paidNumbers.value.includes(invoice.number) ? 'paid' : invoice.status
}

const STATUS_TEXT: Record<InvoiceStatus, string> = {
  paid: 'Betalt',
  unpaid: 'Ubetalt',
  overdue: 'Forfalt',
}

const STATUS_TONE: Record<InvoiceStatus, 'success' | 'danger' | undefined> = {
  paid: 'success',
  unpaid: undefined,
  overdue: 'danger',
}

const overdueCount = computed(() => invoices.value.filter((invoice) => statusOf(invoice) === 'overdue').length)
const overdueTitle = computed(() =>
  overdueCount.value === 1 ? 'Du har 1 forfalt faktura' : `Du har ${overdueCount.value} forfalte fakturaer`,
)

// The question before paying.
const dialogOpen = ref(false)
const selected = ref<Invoice | null>(null)

function askToPay(invoice: Invoice): void {
  selected.value = invoice
  dialogOpen.value = true
}

// The result of a payment, in alerts that are always in the page so that they are announced.
const successNumber = ref<string | null>(null)
const errorMessage = ref<string | null>(null)

// Where focus goes after a payment, since the button that was pressed is gone.
const rowHeaders = ref<Record<string, HTMLElement | null>>({})
const pendingFocus = ref<string | null>(null)

function setRowHeader(number: string, element: unknown): void {
  rowHeaders.value[number] = element instanceof HTMLElement ? element : null
}

function focusPaidRow(): void {
  if (pendingFocus.value === null) return
  rowHeaders.value[pendingFocus.value]?.focus()
}

async function confirmPayment(): Promise<void> {
  const invoice = selected.value
  dialogOpen.value = false
  if (invoice === null) return

  successNumber.value = null
  errorMessage.value = null

  const result = await payInvoice(invoice.number, scenario)
  if (result.ok) {
    paidNumbers.value = [...paidNumbers.value, invoice.number]
    successNumber.value = invoice.number
    pendingFocus.value = invoice.number
    await nextTick()
    focusPaidRow()
  }
  else {
    errorMessage.value = result.message
  }
}

function onDialogClose(): void {
  // The dialog gives focus back to the button that opened it. When that button went away with the
  // payment, focus goes to the invoice that was paid instead.
  focusPaidRow()
  pendingFocus.value = null
}
</script>

<template>
  <main class="faktura-liste">
    <VdStack gap="l">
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
          :open="successNumber !== null"
        >
          <template v-if="successNumber !== null">
            Takk! Vi har mottatt betalingen for faktura {{ successNumber }}.
          </template>
        </VdAlert>

        <VdAlert
          tone="danger"
          announce="assertive"
          :open="errorMessage !== null"
        >
          <template v-if="errorMessage !== null">
            {{ errorMessage }}
          </template>
        </VdAlert>

        <table
          class="faktura-liste__table"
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
                class="faktura-liste__row-header"
              >
                {{ invoice.number }}
              </th>
              <td>{{ invoice.amount }}</td>
              <td>{{ invoice.dueDate }}</td>
              <td>
                <VdText
                  as="span"
                  weight="medium"
                  :tone="STATUS_TONE[statusOf(invoice)]"
                >
                  {{ STATUS_TEXT[statusOf(invoice)] }}
                </VdText>
              </td>
              <td>
                <VdButton
                  v-if="statusOf(invoice) !== 'paid'"
                  @click="askToPay(invoice)"
                >
                  Betal faktura {{ invoice.number }}
                </VdButton>
              </td>
            </tr>
          </tbody>
        </table>

        <VdDialog
          v-model:open="dialogOpen"
          :title="selected ? `Betale faktura ${selected.number}?` : ''"
          size="s"
          @close="onDialogClose"
        >
          <VdText v-if="selected">
            Vi trekker {{ selected.amount }} fra betalingskortet du har registrert hos oss.
          </VdText>
          <template #actions>
            <VdButton
              autofocus
              @click="dialogOpen = false"
            >
              Avbryt
            </VdButton>
            <VdButton
              variant="primary"
              @click="confirmPayment"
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
  padding: var(--vd-space-m);
}

.faktura-liste__table {
  inline-size: 100%;
  border-collapse: collapse;
}

.faktura-liste__table th,
.faktura-liste__table td {
  padding: var(--vd-space-s) var(--vd-space-m) var(--vd-space-s) 0;
  border-block-end: var(--vd-border-width-default) solid var(--vd-color-border-default);
  text-align: start;
  vertical-align: middle;
}

.faktura-liste__table thead th {
  font-weight: var(--vd-font-weight-bold);
}

.faktura-liste__row-header {
  font-weight: var(--vd-font-weight-medium);
}

.faktura-liste__row-header:focus {
  outline: var(--vd-focus-ring-width) solid var(--vd-color-border-focus);
  outline-offset: var(--vd-focus-ring-offset);
}
</style>
