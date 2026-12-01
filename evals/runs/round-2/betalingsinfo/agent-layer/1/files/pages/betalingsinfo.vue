<script setup lang="ts">
import { VdAlert, VdButton, VdHeading, VdRadioGroup, VdStack, VdTextField } from '@varde/vue'
import { nextTick, ref, useTemplateRef } from 'vue'
import { getPaymentInfo, savePaymentInfo, type Delivery } from '~/data/betalingsinfo'

const scenario = useScenario()
const initial = await getPaymentInfo(scenario)

const email = ref(initial.email)
const delivery = ref<string | undefined>(initial.delivery)
const emailError = ref('')
const saving = ref(false)
const saved = ref(false)
const saveError = ref('')

const emailField = useTemplateRef<InstanceType<typeof VdTextField>>('emailField')

const deliveryOptions = [
  { value: 'email', label: 'E-post' },
  { value: 'efaktura', label: 'eFaktura' },
  { value: 'paper', label: 'Papir', description: '49 kr per faktura' },
]

function isDelivery(value: string | undefined): value is Delivery {
  return value === 'email' || value === 'efaktura' || value === 'paper'
}

function validateEmail(value: string): string {
  const trimmed = value.trim()
  if (trimmed === '') return 'Skriv inn e-postadressen'
  if (!trimmed.includes('@')) return 'Skriv en e-postadresse med @, for eksempel navn@example.no'
  return ''
}

async function save(): Promise<void> {
  // Close earlier messages, so a new one is announced when it is opened again.
  saved.value = false
  saveError.value = ''

  emailError.value = validateEmail(email.value)
  if (emailError.value) {
    await nextTick()
    emailField.value?.focus()
    return
  }
  if (!isDelivery(delivery.value)) return

  saving.value = true
  try {
    const result = await savePaymentInfo({ email: email.value.trim(), delivery: delivery.value }, scenario)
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
        @submit.prevent="save"
      >
        <VdStack
          gap="l"
          align="stretch"
        >
          <VdTextField
            ref="emailField"
            v-model="email"
            label="E-postadresse"
            description="Vi sender faktura eller varsel om ny faktura hit."
            :error="emailError || undefined"
            type="email"
            name="email"
            autocomplete="email"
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
            :open="saveError !== ''"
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
  padding: var(--vd-space-l);
}
</style>
