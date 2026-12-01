<script setup lang="ts">
import { buyExtraData, getDataUsage } from '~/data/dataforbruk'

// The screen built from raw elements, with no component of Varde: what an accessible screen
// that does what the brief says looks like without the design system. It passes the acceptance
// checks and the accessibility check, and fails the guardrails. Where a check accepts more than
// one way, this takes the one Varde does not: the question is an alert dialog made by hand,
// in the way that was the usual one before the browser had a modal of its own. It lies on a
// veil that covers the page, so the pointer reaches nothing behind it; it keeps the Tab key in
// itself, so the keyboard does not either; and it says that it is modal, so a screen reader
// leaves the rest alone. It moves focus into itself and puts it back, and closes on Escape.

const scenario = useScenario()
const usage = await getDataUsage(scenario)

const gb = (amount: number) => String(amount).replace('.', ',')
const share = usage.usedGb === null ? undefined : usage.usedGb / usage.includedGb
const nearlyUsedUp = share !== undefined && share >= 0.8 && share < 1
const usedUp = share !== undefined && share >= 1
const usageText = usage.usedGb === null ? '' : `${gb(usage.usedGb)} GB av ${gb(usage.includedGb)} GB`

const asking = ref(false)
const message = ref('')
const buyButton = useTemplateRef<HTMLButtonElement>('buyButton')
const cancelButton = useTemplateRef<HTMLButtonElement>('cancelButton')
const confirmButton = useTemplateRef<HTMLButtonElement>('confirmButton')

async function ask() {
  asking.value = true
  await nextTick()
  cancelButton.value?.focus()
}

/** Keeps the Tab key in the question: from its last answer it goes to its first, and with Shift from the first to the last. */
function keepInside(event: KeyboardEvent) {
  const [from, to] = event.shiftKey ? [cancelButton.value, confirmButton.value] : [confirmButton.value, cancelButton.value]
  if (document.activeElement !== from) return
  event.preventDefault()
  to?.focus()
}

/** Takes the question away and puts focus back on the button that asked it. */
async function close() {
  asking.value = false
  await nextTick()
  buyButton.value?.focus()
}

async function buy() {
  const result = await buyExtraData(scenario)
  await close()
  message.value = result.ok ? '5 GB ekstra data er lagt til.' : result.message
}
</script>

<template>
  <div>
    <!-- Everything but the question. While the question is asked, the veil lies over it. -->
    <div class="side">
      <h1>Dataforbruk</h1>
      <p>{{ usage.subscription }}, {{ usage.number }}</p>
      <template v-if="usage.usedGb !== null">
        <p>Brukt denne måneden: {{ usageText }}</p>
        <meter
          aria-label="Brukt denne måneden"
          min="0"
          :max="usage.includedGb"
          :value="usage.usedGb"
          :aria-valuetext="usageText"
        />
      </template>
      <p v-else>
        Forbruket er ikke tilgjengelig akkurat nå.
      </p>
      <div
        v-if="nearlyUsedUp"
        class="melding"
      >
        <p><strong>Du har snart brukt opp dataen</strong></p>
        <p>Når all dataen er brukt, settes hastigheten ned resten av måneden.</p>
      </div>
      <div
        v-if="usedUp"
        class="melding"
      >
        <p><strong>Dataen er brukt opp</strong></p>
        <p>Hastigheten er satt ned resten av måneden. Kjøp ekstra data for å få full hastighet igjen.</p>
      </div>
      <p>
        <button
          ref="buyButton"
          type="button"
          @click="ask"
        >
          Kjøp ekstra data
        </button>
      </p>
      <p role="status">
        {{ message }}
      </p>
    </div>
    <div
      v-if="asking"
      class="bakteppe"
    >
      <div
        class="sporsmal"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="sporsmal-tittel"
        aria-describedby="sporsmal-forklaring"
        @keydown.esc="close"
        @keydown.tab="keepInside"
      >
        <h2 id="sporsmal-tittel">
          Kjøpe 5 GB ekstra data?
        </h2>
        <p id="sporsmal-forklaring">
          Det koster 99 kr, som kommer på neste faktura. Du kan bruke dataen med en gang.
        </p>
        <button
          ref="cancelButton"
          type="button"
          @click="close"
        >
          Avbryt
        </button>
        <button
          ref="confirmButton"
          type="button"
          @click="buy"
        >
          Kjøp
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.side {
  max-inline-size: 45rem;
  padding: 1.5rem;
}

.melding {
  padding-inline: 1rem;
  border: 2px solid currentcolor;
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
