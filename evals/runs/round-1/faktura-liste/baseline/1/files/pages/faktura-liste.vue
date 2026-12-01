<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import type { ComponentPublicInstance } from 'vue'
import InvoiceCard from '~/components/faktura-liste/InvoiceCard.vue'
import PayDialog from '~/components/faktura-liste/PayDialog.vue'
import { getInvoices, payInvoice } from '~/data/faktura-liste'
import type { Invoice } from '~/data/faktura-liste'

useHead({ title: 'Dine fakturaer' })

const scenario = useScenario()

const { data } = await useAsyncData(`faktura-liste-${scenario}`, () => getInvoices(scenario))

// payInvoice does not keep a payment, so the screen remembers what the customer has paid while it is open.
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

type InvoiceCardInstance = InstanceType<typeof InvoiceCard>
const cards = new Map<string, InvoiceCardInstance>()

function setCard(number: string, el: Element | ComponentPublicInstance | null) {
  if (el) cards.set(number, el as unknown as InvoiceCardInstance)
  else cards.delete(number)
}

const pending = ref<Invoice | null>(null)
const paying = ref(false)

const successOpen = ref(false)
const successMessage = ref('')
const errorOpen = ref(false)
const errorMessage = ref('')

function askToPay(invoice: Invoice) {
  if (paying.value) return
  pending.value = invoice
}

async function onCancel() {
  const number = pending.value?.number
  pending.value = null
  await nextTick()
  if (number) cards.get(number)?.focusPayButton()
}

async function onConfirm() {
  const invoice = pending.value
  pending.value = null
  if (!invoice) return

  paying.value = true
  // Closing the alerts first lets the next message be read out again, even if it is the same text.
  successOpen.value = false
  errorOpen.value = false
  const result = await payInvoice(invoice.number, scenario)
  paying.value = false
  await nextTick()

  if (result.ok) {
    paidNumbers.value = new Set(paidNumbers.value).add(invoice.number)
    successMessage.value = `Takk! Vi har mottatt betalingen for faktura ${invoice.number}.`
    successOpen.value = true
    await nextTick()
    // The pay button is gone, so focus moves to the invoice that was paid.
    cards.get(invoice.number)?.focusHeading()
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
  <VdStack
    gap="xl"
    class="faktura-liste"
  >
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
          :ref="(el) => setCard(invoice.number, el)"
          :invoice="invoice"
          @pay="askToPay"
        />
      </VdStack>
    </template>

    <PayDialog
      v-if="pending"
      :invoice="pending"
      @cancel="onCancel"
      @confirm="onConfirm"
    />
  </VdStack>
</template>

<style scoped>
.faktura-liste {
  max-inline-size: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-3xl) var(--vd-space-m);
}

.faktura-liste__list {
  margin: 0;
  padding: 0;
  list-style: none;
}
</style>
