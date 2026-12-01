<script setup lang="ts">
import { getInvoices, payInvoice } from '~/data/faktura-liste'
import type { Invoice } from '~/data/faktura-liste'

// The screen built from raw elements, with no component of Varde: what an accessible screen
// that does what the brief says looks like without the design system. It passes the acceptance
// checks and the accessibility check, and fails the guardrails. Where a check accepts more than
// one way, this takes the one Varde does not: the invoices are the rows of a table, the status
// is shown in capitals by CSS, the question is an alert dialog made by hand, which makes the
// rest of the page inert while it is asked, and when an invoice is paid keyboard focus is moved
// to the message that says so.

const scenario = useScenario()
const invoices = ref(await getInvoices(scenario))

const STATUS = { paid: 'Betalt', unpaid: 'Ubetalt', overdue: 'Forfalt' } as const
const overdue = computed(() => invoices.value.filter((invoice) => invoice.status === 'overdue').length)

const asked = ref<Invoice>()
/** The button that asked, which gets focus back when the answer is no. */
let asker: HTMLElement | null = null
const message = ref('')
const cancelButton = useTemplateRef<HTMLButtonElement>('cancelButton')
const said = useTemplateRef<HTMLParagraphElement>('said')

async function ask(event: MouseEvent, invoice: Invoice) {
  asker = event.currentTarget instanceof HTMLElement ? event.currentTarget : null
  message.value = ''
  asked.value = invoice
  await nextTick()
  cancelButton.value?.focus()
}

async function cancel() {
  asked.value = undefined
  await nextTick()
  asker?.focus()
}

async function pay() {
  const invoice = asked.value
  if (invoice === undefined) return
  const result = await payInvoice(invoice.number, scenario)
  asked.value = undefined
  if (result.ok) invoice.status = 'paid'
  message.value = result.ok ? `Takk! Vi har mottatt betalingen for faktura ${invoice.number}.` : result.message
  // The button that asked is gone when the invoice is paid. The message takes the focus.
  await nextTick()
  said.value?.focus()
}
</script>

<template>
  <div>
    <!-- Everything but the question. While the question is asked, none of it can be reached. -->
    <div
      class="side"
      :inert="asked !== undefined"
    >
      <h1>Dine fakturaer</h1>
      <div
        v-if="overdue > 0"
        class="varsel"
      >
        <p><strong>{{ overdue === 1 ? 'Du har 1 forfalt faktura' : `Du har ${overdue} forfalte fakturaer` }}</strong></p>
        <p>Betal så snart du kan, så slipper du gebyr for purring.</p>
      </div>
      <div role="status">
        <p
          v-if="message"
          ref="said"
          tabindex="-1"
        >
          {{ message }}
        </p>
      </div>
      <p v-if="invoices.length === 0">
        Du har ikke fått noen fakturaer ennå.
      </p>
      <table v-else>
        <caption>Fakturaer</caption>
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
            <th scope="row">
              {{ invoice.number }}
            </th>
            <td>{{ invoice.amount }}</td>
            <td>{{ invoice.dueDate }}</td>
            <td class="status">
              {{ STATUS[invoice.status] }}
            </td>
            <td>
              <button
                v-if="invoice.status !== 'paid'"
                type="button"
                @click="ask($event, invoice)"
              >
                Betal faktura {{ invoice.number }}
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div
      v-if="asked"
      class="bakteppe"
    >
      <div
        class="sporsmal"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="sporsmal-tittel"
        aria-describedby="sporsmal-forklaring"
        @keydown.esc="cancel"
      >
        <h2 id="sporsmal-tittel">
          Betale faktura {{ asked.number }}?
        </h2>
        <p id="sporsmal-forklaring">
          Vi trekker {{ asked.amount }} fra betalingskortet du har registrert hos oss.
        </p>
        <button
          ref="cancelButton"
          type="button"
          @click="cancel"
        >
          Avbryt
        </button>
        <button
          type="button"
          @click="pay"
        >
          Betal {{ asked.amount }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.side {
  max-inline-size: 50rem;
  padding: 1.5rem;
}

.varsel {
  padding-inline: 1rem;
  border: 2px solid currentcolor;
}

th,
td {
  padding: 0.25rem 1rem 0.25rem 0;
  text-align: start;
}

.status {
  text-transform: uppercase;
}

.bakteppe {
  position: fixed;
  inset: 0;
  display: grid;
  place-items: center;
  background-color: rgb(0 0 0 / 50%);
}

.sporsmal {
  max-inline-size: 24rem;
  padding: 1.5rem;
  border: 2px solid currentcolor;
  background-color: Canvas;
  color: CanvasText;
}

.sporsmal button + button {
  margin-inline-start: 0.5rem;
}
</style>
