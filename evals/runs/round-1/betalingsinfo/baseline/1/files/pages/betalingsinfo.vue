<script setup lang="ts">
import { nextTick, ref } from 'vue'
import type { VdRadioOption } from '@varde/vue'
import { getPaymentInfo, savePaymentInfo } from '~/data/betalingsinfo'
import type { Delivery } from '~/data/betalingsinfo'

useHead({ title: 'Betalingsinformasjon – Varde Min side' })

const scenario = useScenario()

const { data: initial } = await useAsyncData(`betalingsinfo-${scenario}`, () => getPaymentInfo(scenario))

const email = ref(initial.value?.email ?? '')
const delivery = ref<string | undefined>(initial.value?.delivery ?? 'email')

const deliveryOptions: VdRadioOption[] = [
  { value: 'email', label: 'E-post' },
  { value: 'efaktura', label: 'eFaktura' },
  { value: 'paper', label: 'Papir', description: '49 kr per faktura' },
]

const emailError = ref('')
const emailField = ref<{ focus: () => void } | null>(null)

const saving = ref(false)
const saved = ref(false)
const saveError = ref('')

function validateEmail(value: string): string {
  const trimmed = value.trim()
  if (trimmed === '') return 'Skriv inn e-postadressen'
  if (!trimmed.includes('@')) return 'Skriv en e-postadresse med @, for eksempel navn@example.no'
  return ''
}

function isDelivery(value: string | undefined): value is Delivery {
  return value === 'email' || value === 'efaktura' || value === 'paper'
}

async function onSubmit() {
  if (saving.value) return

  // Skjul tidligere beskjeder, slik at en ny beskjed blir lest opp på nytt.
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
    } else {
      saveError.value = result.message
    }
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="betalingsinfo">
    <VdStack gap="l">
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
            autocomplete="email"
            name="email"
            required
            :error="emailError || undefined"
          />

          <VdRadioGroup
            v-model="delivery"
            legend="Hvordan vil du ha fakturaen?"
            name="delivery"
            :options="deliveryOptions"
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

          <VdStack direction="horizontal">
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
  </div>
</template>

<style scoped>
.betalingsinfo {
  max-inline-size: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-xl) var(--vd-space-m);
}
</style>
