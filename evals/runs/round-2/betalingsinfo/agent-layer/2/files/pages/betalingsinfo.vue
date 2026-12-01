<script setup lang="ts">
import { VdAlert, VdButton, VdHeading, VdRadioGroup, VdStack, VdTextField } from '@varde/vue'
import { nextTick, ref, useTemplateRef } from 'vue'
import { getPaymentInfo, savePaymentInfo, type Delivery } from '~/data/betalingsinfo'

const scenario = useScenario()
const initial = await getPaymentInfo(scenario)

const email = ref(initial.email)
const delivery = ref<string | undefined>(initial.delivery)

const emailError = ref<string>()
const saving = ref(false)
const saved = ref(false)
const saveError = ref<string>()

const emailField = useTemplateRef<InstanceType<typeof VdTextField>>('emailField')

const deliveryOptions = [
  { value: 'email', label: 'E-post' },
  { value: 'efaktura', label: 'eFaktura' },
  { value: 'paper', label: 'Papir', description: '49 kr per faktura' },
]

function validateEmail(value: string): string | undefined {
  const trimmed = value.trim()
  if (trimmed === '') return 'Skriv inn e-postadressen'
  if (!trimmed.includes('@')) return 'Skriv en e-postadresse med @, for eksempel navn@example.no'
  return undefined
}

async function onSubmit(): Promise<void> {
  saved.value = false
  saveError.value = undefined

  emailError.value = validateEmail(email.value)
  if (emailError.value) {
    await nextTick()
    emailField.value?.focus()
    return
  }

  saving.value = true
  try {
    const result = await savePaymentInfo(
      { email: email.value.trim(), delivery: delivery.value as Delivery },
      scenario,
    )
    // Let the closed alerts reach the page before one is opened, so a repeated message is read out again.
    await nextTick()
    if (result.ok) {
      email.value = email.value.trim()
      saved.value = true
    }
    else {
      saveError.value = result.message
    }
  }
  finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="betalingsinfo">
    <VdStack gap="xl">
      <VdHeading :level="1">
        Betalingsinformasjon
      </VdHeading>

      <form
        novalidate
        @submit.prevent="onSubmit"
      >
        <VdStack gap="l">
          <VdTextField
            ref="emailField"
            v-model="email"
            label="E-postadresse"
            description="Vi sender faktura eller varsel om ny faktura hit."
            type="email"
            name="email"
            autocomplete="email"
            :error="emailError"
            required
          />

          <VdRadioGroup
            v-model="delivery"
            legend="Hvordan vil du ha fakturaen?"
            :options="deliveryOptions"
            name="delivery"
          />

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
            :open="Boolean(saveError)"
          >
            {{ saveError }}
          </VdAlert>

          <VdStack align="start">
            <VdButton
              type="submit"
              variant="primary"
              :loading="saving"
              loading-label="Lagrer"
            >
              Lagre
            </VdButton>
          </VdStack>
        </VdStack>
      </form>
    </VdStack>
  </div>
</template>

<style scoped>
.betalingsinfo {
  max-inline-size: var(--vd-size-content-max);
  padding: var(--vd-space-m);
}
</style>
