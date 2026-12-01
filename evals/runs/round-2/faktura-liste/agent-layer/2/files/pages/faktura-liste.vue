<script setup lang="ts">
import { VdAlert, VdButton, VdDialog, VdHeading, VdStack, VdText } from '@varde/vue'
import { computed, nextTick, ref } from 'vue'
import { getInvoices, payInvoice, type Invoice, type InvoiceStatus } from '~/data/faktura-liste'

const scenario = useScenario()
const loaded = ref<Invoice[]>(await getInvoices(scenario))

// payInvoice keeps nothing, so the screen remembers what the customer has paid while it is open.
const paidNumbers = ref<string[]>([])

const invoices = computed<Invoice[]>(() =>
  loaded.value.map((invoice) =>
    paidNumbers.value.includes(invoice.number) ? { ...invoice, status: 'paid' } : invoice,
  ),
)

const overdueCount = computed(() => invoices.value.filter((invoice) => invoice.status === 'overdue').length)
const overdueTitle = computed(() =>
  overdueCount.value === 1 ? 'Du har 1 forfalt faktura' : `Du har ${overdueCount.value} forfalte fakturaer`,
)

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

const selected = ref<Invoice | null>(null)
const dialogOpen = ref(false)
const paying = ref<string | null>(null)

const successOpen = ref(false)
const successNumber = ref('')
const errorOpen = ref(false)
const errorMessage = ref('')

// Not reactive: function refs run during render, and the elements are only read to move focus.
const rowHeaders = new Map<string, HTMLElement>()

function setRowHeader(number: string, el: unknown): void {
  if (el instanceof HTMLElement) rowHeaders.set(number, el)
  else rowHeaders.delete(number)
}

function askToPay(invoice: Invoice): void {
  selected.value = invoice
  dialogOpen.value = true
}

function cancel(): void {
  dialogOpen.value = false
}

async function confirmPayment(): Promise<void> {
  const invoice = selected.value
  if (invoice === null) return
  dialogOpen.value = false
  successOpen.value = false
  errorOpen.value = false
  paying.value = invoice.number

  const result = await payInvoice(invoice.number, scenario)
  paying.value = null

  // Let the closed alerts empty their live regions, so the new message is read out.
  await nextTick()

  if (result.ok) {
    paidNumbers.value = [...paidNumbers.value, invoice.number]
    successNumber.value = invoice.number
    successOpen.value = true
    // The pay button is gone with the payment. Focus goes to the invoice that was paid.
    await nextTick()
    rowHeaders.get(invoice.number)?.focus()
  }
  else {
    errorMessage.value = result.message
    errorOpen.value = true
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

      <VdStack
        v-else
        gap="l"
      >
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

        <div class="table-wrapper">
          <table class="invoices">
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
                      :weight="invoice.status === 'overdue' ? 'bold' : undefined"
                    >
                      {{ STATUS_TEXT[invoice.status] }}
                    </VdText>
                    <VdButton
                      v-if="invoice.status !== 'paid'"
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
      </VdStack>
    </VdStack>

    <VdDialog
      v-if="selected"
      v-model:open="dialogOpen"
      :title="`Betale faktura ${selected.number}?`"
      size="s"
    >
      <VdText>Vi trekker {{ selected.amount }} fra betalingskortet du har registrert hos oss.</VdText>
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
  </main>
</template>

<style scoped>
.page {
  padding: var(--vd-space-xl) var(--vd-space-m);
  max-inline-size: var(--vd-size-content-max);
  margin-inline: auto;
}

.table-wrapper {
  overflow-x: auto;
}

.invoices {
  inline-size: 100%;
  border-collapse: collapse;
  font-family: var(--vd-font-family-base);
  font-size: var(--vd-font-size-m);
  color: var(--vd-color-text-default);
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
}

.invoices .row-header {
  font-weight: var(--vd-font-weight-medium);
}

.row-header:focus {
  outline: var(--vd-focus-ring-width) solid var(--vd-color-border-focus);
  outline-offset: calc(-1 * var(--vd-focus-ring-width));
}
</style>
