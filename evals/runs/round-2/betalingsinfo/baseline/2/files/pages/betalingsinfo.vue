<script setup lang="ts">
import type { VdRadioOption } from '@varde/vue'
import { getPaymentInfo, savePaymentInfo, type Delivery } from '~/data/betalingsinfo'

useHead({ title: 'Betalingsinformasjon' })

const scenario = useScenario()

const { data: saved } = await useAsyncData('betalingsinfo', () => getPaymentInfo(scenario))

const email = ref(saved.value?.email ?? '')
const delivery = ref<Delivery>(saved.value?.delivery ?? 'email')

const deliveryOptions: VdRadioOption[] = [
  { value: 'email', label: 'E-post' },
  { value: 'efaktura', label: 'eFaktura' },
  { value: 'paper', label: 'Papir', description: '49 kr per faktura' },
]

const emailField = ref<{ focus: () => void } | null>(null)
const emailError = ref('')
const saving = ref(false)
const savedOk = ref(false)
const saveError = ref('')

function validateEmail(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) return 'Skriv inn e-postadressen'
  if (!trimmed.includes('@')) return 'Skriv en e-postadresse med @, for eksempel navn@example.no'
  return ''
}

function onDeliveryChange(value: string | undefined) {
  if (value === 'email' || value === 'efaktura' || value === 'paper') delivery.value = value
}

async function onSubmit() {
  if (saving.value) return

  // Close earlier messages first, so a new message is announced again.
  savedOk.value = false
  saveError.value = ''

  emailError.value = validateEmail(email.value)
  if (emailError.value) {
    emailField.value?.focus()
    return
  }

  saving.value = true
  await nextTick()
  try {
    const result = await savePaymentInfo(
      { email: email.value, delivery: delivery.value },
      scenario,
    )
    if (result.ok) {
      savedOk.value = true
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
            autocomplete="email"
            name="email"
            required
            :error="emailError || undefined"
          />

          <VdRadioGroup
            :model-value="delivery"
            legend="Hvordan vil du ha fakturaen?"
            :options="deliveryOptions"
            name="delivery"
            @update:model-value="onDeliveryChange"
          />

          <VdAlert
            tone="success"
            announce="polite"
            :open="savedOk"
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

          <div>
            <VdButton
              variant="primary"
              type="submit"
              :loading="saving"
              loading-label="Lagrer"
            >
              Lagre
            </VdButton>
          </div>
        </VdStack>
      </form>
    </VdStack>
  </div>
</template>

<style scoped>
.betalingsinfo {
  max-inline-size: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-l);
}
</style>
