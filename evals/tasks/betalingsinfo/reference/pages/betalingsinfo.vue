<script setup lang="ts">
import { VdAlert, VdButton, VdHeading, VdRadioGroup, VdStack, VdTextField } from '@varde/vue'
import { getPaymentInfo, savePaymentInfo } from '~/data/betalingsinfo'
import type { Delivery } from '~/data/betalingsinfo'

const scenario = useScenario()
const info = await getPaymentInfo(scenario)

const OPTIONS: { value: Delivery; label: string; description?: string }[] = [
  { value: 'email', label: 'E-post' },
  { value: 'efaktura', label: 'eFaktura' },
  { value: 'paper', label: 'Papir', description: '49 kr per faktura' },
]

const email = ref(info.email)
const delivery = ref<Delivery>(info.delivery)
// The model of the group is any string. Only the value of one of the options is taken from it.
const chosenDelivery = computed<string | undefined>({
  get: () => delivery.value,
  set: (value) => {
    const option = OPTIONS.find((one) => one.value === value)
    if (option !== undefined) delivery.value = option.value
  },
})
const emailError = ref<string>()
const saving = ref(false)
const saved = ref(false)
const failure = ref('')
const emailField = useTemplateRef('emailField')

/** What is wrong with the address, or `undefined` when it can be saved. */
function errorOf(address: string): string | undefined {
  if (address === '') return 'Skriv inn e-postadressen'
  if (!address.includes('@')) return 'Skriv en e-postadresse med @, for eksempel navn@example.no'
  return undefined
}

async function save() {
  // Both messages are closed first, so that the one this save ends in is read out again.
  saved.value = false
  failure.value = ''
  const address = email.value.trim()
  emailError.value = errorOf(address)
  if (emailError.value !== undefined) {
    emailField.value?.focus()
    return
  }
  saving.value = true
  await nextTick()
  const result = await savePaymentInfo({ email: address, delivery: delivery.value }, scenario)
  saving.value = false
  saved.value = result.ok
  failure.value = result.ok ? '' : result.message
}
</script>

<template>
  <VdStack
    class="betalingsinfo"
    gap="l"
  >
    <VdHeading :level="1">
      Betalingsinformasjon
    </VdHeading>
    <form
      novalidate
      @submit.prevent="save"
    >
      <VdStack gap="l">
        <VdTextField
          ref="emailField"
          v-model="email"
          label="E-postadresse"
          description="Vi sender faktura eller varsel om ny faktura hit."
          :error="emailError"
          type="email"
          name="email"
          autocomplete="email"
          required
        />
        <VdRadioGroup
          v-model="chosenDelivery"
          legend="Hvordan vil du ha fakturaen?"
          :options="OPTIONS"
          name="delivery"
        />
        <!-- Both messages are in the page from the start, closed, so that opening one is read out. -->
        <VdAlert
          tone="success"
          announce="polite"
          :open="saved"
        >
          Betalingsinformasjonen er lagret.
        </VdAlert>
        <VdAlert
          tone="danger"
          announce="assertive"
          :open="failure !== ''"
        >
          {{ failure }}
        </VdAlert>
        <VdStack align="start">
          <VdButton
            variant="primary"
            type="submit"
            :loading="saving"
            loading-label="Lagrer"
          >
            Lagre
          </VdButton>
        </VdStack>
      </VdStack>
    </form>
  </VdStack>
</template>

<style scoped>
.betalingsinfo {
  max-inline-size: var(--vd-size-content-max);
  padding: var(--vd-space-l);
}
</style>
