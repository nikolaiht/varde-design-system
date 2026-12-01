<script setup lang="ts">
import { VdAlert, VdButton, VdDialog, VdHeading, VdStack, VdText } from '@varde/vue'
import FakturaPunkt from '~/components/faktura-liste/FakturaPunkt.vue'
import { getInvoices, payInvoice } from '~/data/faktura-liste'
import type { Invoice } from '~/data/faktura-liste'

const scenario = useScenario()
// The payments are not kept by the data, so the page holds the invoices as they are after them.
const invoices = ref(await getInvoices(scenario))

const overdue = computed(() => invoices.value.filter((invoice) => invoice.status === 'overdue').length)

/** The invoice the question is about. It is kept when the question closes, so the question does not lose its words while it goes. */
const asked = ref<Invoice>()
const asking = ref(false)
const paying = ref(false)
/** The number of the invoice whose payment was received last, or empty when none is to be told of. */
const received = ref('')
const failure = ref('')

function ask(invoice: Invoice) {
  // Both messages are closed first, so that the one this payment ends in is read out again.
  received.value = ''
  failure.value = ''
  asked.value = invoice
  asking.value = true
}

async function pay() {
  const invoice = asked.value
  // The question is only asked of an invoice, so there is one to pay.
  if (invoice === undefined) return
  paying.value = true
  const result = await payInvoice(invoice.number, scenario)
  paying.value = false
  asking.value = false
  if (!result.ok) {
    failure.value = result.message
    return
  }
  // The item of the invoice takes focus when it is paid: its button, which had it, is gone.
  invoice.status = 'paid'
  received.value = invoice.number
}
</script>

<template>
  <VdStack
    class="faktura-liste"
    gap="l"
  >
    <VdHeading :level="1">
      Dine fakturaer
    </VdHeading>
    <VdAlert
      v-if="overdue > 0"
      tone="warning"
      :title="overdue === 1 ? 'Du har 1 forfalt faktura' : `Du har ${overdue} forfalte fakturaer`"
    >
      Betal så snart du kan, så slipper du gebyr for purring.
    </VdAlert>
    <!-- Both messages are in the page from the start, closed, so that opening one is read out. -->
    <VdAlert
      tone="success"
      announce="polite"
      :open="received !== ''"
    >
      Takk! Vi har mottatt betalingen for faktura {{ received }}.
    </VdAlert>
    <VdAlert
      tone="danger"
      announce="assertive"
      :open="failure !== ''"
    >
      {{ failure }}
    </VdAlert>
    <VdText v-if="invoices.length === 0">
      Du har ikke fått noen fakturaer ennå.
    </VdText>
    <VdStack
      v-else
      as="ul"
      gap="m"
    >
      <FakturaPunkt
        v-for="invoice in invoices"
        :key="invoice.number"
        :invoice="invoice"
        @pay="ask(invoice)"
      />
    </VdStack>
    <VdDialog
      v-model:open="asking"
      :title="asked === undefined ? '' : `Betale faktura ${asked.number}?`"
      size="s"
    >
      <VdText>Vi trekker {{ asked?.amount }} fra betalingskortet du har registrert hos oss.</VdText>
      <template #actions>
        <VdButton
          autofocus
          @click="asking = false"
        >
          Avbryt
        </VdButton>
        <VdButton
          variant="primary"
          :loading="paying"
          loading-label="Betaler"
          @click="pay"
        >
          Betal {{ asked?.amount }}
        </VdButton>
      </template>
    </VdDialog>
  </VdStack>
</template>

<style scoped>
.faktura-liste {
  max-inline-size: var(--vd-size-content-max);
  padding: var(--vd-space-l);
}
</style>
