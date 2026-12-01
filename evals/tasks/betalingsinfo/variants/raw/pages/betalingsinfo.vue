<script setup lang="ts">
import { getPaymentInfo, savePaymentInfo } from '~/data/betalingsinfo'
import type { Delivery } from '~/data/betalingsinfo'

// The screen built from raw elements, with no component of Varde: what an accessible screen
// that does what the brief says looks like without the design system. It passes the acceptance
// checks and the accessibility check, and fails the guardrails. Where a check accepts more than
// one way, this takes the one Varde does not: the error message is a part of the label of the
// field, and so of its name, the options are a fieldset, and what papir costs is in its label.

const scenario = useScenario()
const info = await getPaymentInfo(scenario)

const email = ref(info.email)
const delivery = ref<Delivery>(info.delivery)
const emailError = ref('')
const saved = ref(false)
const failure = ref('')
const emailField = useTemplateRef<HTMLInputElement>('emailField')

function errorOf(address: string): string {
  if (address === '') return 'Skriv inn e-postadressen'
  if (!address.includes('@')) return 'Skriv en e-postadresse med @, for eksempel navn@example.no'
  return ''
}

async function save() {
  saved.value = false
  failure.value = ''
  const address = email.value.trim()
  emailError.value = errorOf(address)
  if (emailError.value !== '') {
    emailField.value?.focus()
    return
  }
  const result = await savePaymentInfo({ email: address, delivery: delivery.value }, scenario)
  saved.value = result.ok
  failure.value = result.ok ? '' : result.message
}
</script>

<template>
  <div class="side">
    <h1>Betalingsinformasjon</h1>
    <form
      novalidate
      @submit.prevent="save"
    >
      <p>
        <label for="epost">
          E-postadresse
          <strong
            v-if="emailError"
            class="feil"
          >{{ emailError }}</strong>
        </label>
        <input
          id="epost"
          ref="emailField"
          v-model="email"
          type="email"
          name="email"
          autocomplete="email"
          aria-describedby="epost-forklaring"
          :aria-invalid="emailError ? 'true' : undefined"
        >
        <span id="epost-forklaring">Vi sender faktura eller varsel om ny faktura hit.</span>
      </p>
      <fieldset>
        <legend>Hvordan vil du ha fakturaen?</legend>
        <label>
          <input
            v-model="delivery"
            type="radio"
            name="delivery"
            value="email"
          >
          E-post
        </label>
        <label>
          <input
            v-model="delivery"
            type="radio"
            name="delivery"
            value="efaktura"
          >
          eFaktura
        </label>
        <label>
          <input
            v-model="delivery"
            type="radio"
            name="delivery"
            value="paper"
          >
          Papir <small>49 kr per faktura</small>
        </label>
      </fieldset>
      <p role="status">
        <template v-if="saved">
          Betalingsinformasjonen er lagret.
        </template>
      </p>
      <p role="alert">
        {{ failure }}
      </p>
      <button type="submit">
        Lagre
      </button>
    </form>
  </div>
</template>

<style scoped>
.side {
  max-inline-size: 45rem;
  padding: 1.5rem;
}

label,
#epost-forklaring {
  display: block;
}

.feil {
  display: block;
}

fieldset {
  margin-block: 1rem;
}
</style>
