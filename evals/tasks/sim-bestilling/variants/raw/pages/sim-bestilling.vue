<script setup lang="ts">
import { orderSim } from '~/data/sim-bestilling'
import type { SimOrder } from '~/data/sim-bestilling'

// The screen built from raw elements, with no component of Varde: what an accessible screen
// that does what the brief says looks like without the design system. It passes the acceptance
// checks and the accessibility check, and fails the guardrails. Where a check accepts more than
// one way, this takes the one Varde does not: the types are a fieldset, the errors are tied to
// their fields in three ways (as an error message, as a description, and as a part of the
// label), the address fields say that they are for a delivery, and the receipt is announced
// from a live region and takes no focus.

const scenario = useScenario()

const type = ref<'physical' | 'esim'>('physical')
const name = ref('')
const address = ref('')
const postalCode = ref('')
const city = ref('')
const email = ref('')

type Field = 'name' | 'address' | 'postalCode' | 'city' | 'email'
const errors = ref<Partial<Record<Field, string>>>({})
const ordered = ref<SimOrder>()
const failure = ref('')
const form = useTemplateRef<HTMLFormElement>('form')

watch(type, () => {
  errors.value = {}
})

function checked(): SimOrder | undefined {
  if (type.value === 'esim') {
    const order = { type: 'esim' as const, email: email.value.trim() }
    errors.value = { email: order.email === '' ? 'Skriv inn e-postadressen din' : order.email.includes('@') ? undefined : 'E-postadressen må inneholde @' }
    return errors.value.email === undefined ? order : undefined
  }
  const order = { type: 'physical' as const, name: name.value.trim(), address: address.value.trim(), postalCode: postalCode.value.trim(), city: city.value.trim() }
  errors.value = {
    name: order.name === '' ? 'Skriv inn navnet ditt' : undefined,
    address: order.address === '' ? 'Skriv inn gateadressen' : undefined,
    postalCode: order.postalCode === '' ? 'Skriv inn postnummeret' : /^\d{4}$/.test(order.postalCode) ? undefined : 'Postnummeret skal ha fire sifre',
    city: order.city === '' ? 'Skriv inn poststedet' : undefined,
  }
  return Object.values(errors.value).every((error) => error === undefined) ? order : undefined
}

async function send() {
  failure.value = ''
  const order = checked()
  if (order === undefined) {
    // The first field that was refused, in the order the fields stand in.
    await nextTick()
    form.value?.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus()
    return
  }
  const result = await orderSim(order, scenario)
  if (result.ok) ordered.value = order
  else failure.value = result.message
}
</script>

<template>
  <div class="side">
    <h1>Bestill nytt SIM</h1>
    <!-- In the page from the start, so that the receipt is read out when it is put here. -->
    <div role="status">
      <template v-if="ordered">
        <h2>Bestillingen er mottatt</h2>
        <p v-if="ordered.type === 'physical'">
          Vi sender SIM-kortet til {{ ordered.address }}, {{ ordered.postalCode }} {{ ordered.city }}. Det kommer i posten innen fem virkedager.
        </p>
        <p v-else>
          Vi sender QR-koden til {{ ordered.email }}. Den kommer i løpet av noen minutter.
        </p>
      </template>
    </div>
    <form
      v-if="!ordered"
      ref="form"
      novalidate
      @submit.prevent="send"
    >
      <fieldset>
        <legend>Hvilken type SIM vil du ha?</legend>
        <input
          id="type-fysisk"
          v-model="type"
          type="radio"
          name="type"
          value="physical"
        >
        <label for="type-fysisk">Fysisk SIM</label>
        <input
          id="type-esim"
          v-model="type"
          type="radio"
          name="type"
          value="esim"
        >
        <label for="type-esim">eSIM</label>
      </fieldset>
      <template v-if="type === 'physical'">
        <p>
          <label for="navn">Navn</label>
          <input
            id="navn"
            v-model="name"
            name="name"
            autocomplete="shipping name"
            :aria-invalid="errors.name ? 'true' : undefined"
            :aria-errormessage="errors.name ? 'navn-feil' : undefined"
          >
          <span
            v-if="errors.name"
            id="navn-feil"
          >{{ errors.name }}</span>
        </p>
        <p>
          <label for="adresse">
            Gateadresse
            <strong v-if="errors.address">{{ errors.address }}</strong>
          </label>
          <input
            id="adresse"
            v-model="address"
            name="address"
            autocomplete="shipping address-line1"
            :aria-invalid="errors.address ? 'true' : undefined"
          >
        </p>
        <p>
          <label for="postnummer">Postnummer</label>
          <input
            id="postnummer"
            v-model="postalCode"
            type="tel"
            name="postal-code"
            autocomplete="shipping postal-code"
            :aria-invalid="errors.postalCode ? 'true' : undefined"
            :aria-describedby="errors.postalCode ? 'postnummer-feil' : undefined"
          >
          <span
            v-if="errors.postalCode"
            id="postnummer-feil"
          >{{ errors.postalCode }}</span>
        </p>
        <p>
          <label for="poststed">Poststed</label>
          <input
            id="poststed"
            v-model="city"
            name="city"
            autocomplete="shipping address-level2"
            :aria-invalid="errors.city ? 'true' : undefined"
            :aria-describedby="errors.city ? 'poststed-feil' : undefined"
          >
          <span
            v-if="errors.city"
            id="poststed-feil"
          >{{ errors.city }}</span>
        </p>
      </template>
      <p v-else>
        <label for="epost">E-postadresse</label>
        <input
          id="epost"
          v-model="email"
          type="email"
          name="email"
          autocomplete="email"
          :aria-invalid="errors.email ? 'true' : undefined"
          :aria-describedby="errors.email ? 'epost-forklaring epost-feil' : 'epost-forklaring'"
        >
        <span id="epost-forklaring">Du får en QR-kode på e-post, som du skanner med mobilen.</span>
        <span
          v-if="errors.email"
          id="epost-feil"
        >{{ errors.email }}</span>
      </p>
      <p role="alert">
        {{ failure }}
      </p>
      <button type="submit">
        Send bestillingen
      </button>
    </form>
  </div>
</template>

<style scoped>
.side {
  max-inline-size: 45rem;
  padding: 1.5rem;
}

p label,
p span,
label strong {
  display: block;
}

fieldset {
  margin-block: 1rem;
}
</style>
