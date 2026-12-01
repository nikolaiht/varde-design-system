<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { getPaymentInfo, savePaymentInfo, type Delivery } from '~/data/betalingsinfo'

useHead({ title: 'Betalingsinformasjon' })

const scenario = useScenario()

const { data: initial } = await useAsyncData('betalingsinfo', () => getPaymentInfo(scenario))

const email = ref(initial.value?.email ?? '')
const delivery = ref<Delivery>(initial.value?.delivery ?? 'email')

const deliveryOptions = [
  { value: 'email', label: 'E-post' },
  { value: 'efaktura', label: 'eFaktura' },
  { value: 'paper', label: 'Papir', description: '49 kr per faktura' },
]

const emailError = ref<string | undefined>(undefined)
const emailField = ref<{ focus: () => void } | null>(null)

const saving = ref(false)
const saved = ref(false)
const saveError = ref('')

function validateEmail(value: string): string | undefined {
  const trimmed = value.trim()
  if (trimmed === '') return 'Skriv inn e-postadressen'
  if (!trimmed.includes('@')) return 'Skriv en e-postadresse med @, for eksempel navn@example.no'
  return undefined
}

function onDeliveryChange(value: string | undefined) {
  if (value === 'email' || value === 'efaktura' || value === 'paper') delivery.value = value
}

async function onSubmit() {
  if (saving.value) return

  // Empty the live regions first, so the same message is announced again on a new attempt.
  saved.value = false
  saveError.value = ''

  emailError.value = validateEmail(email.value)
  if (emailError.value) {
    await nextTick()
    emailField.value?.focus()
    return
  }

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
            name="email"
            autocomplete="email"
            :error="emailError"
          />

          <VdRadioGroup
            :model-value="delivery"
            legend="Hvordan vil du ha fakturaen?"
            name="delivery"
            :options="deliveryOptions"
            @update:model-value="onDeliveryChange"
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

          <VdStack
            direction="horizontal"
            align="start"
          >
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
