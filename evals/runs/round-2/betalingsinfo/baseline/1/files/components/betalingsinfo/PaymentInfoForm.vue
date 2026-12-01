<script setup lang="ts">
import { nextTick, ref, useTemplateRef } from 'vue'
import type { VdRadioOption } from '@varde/vue'
import { savePaymentInfo } from '~/data/betalingsinfo'
import type { Delivery, PaymentInfo } from '~/data/betalingsinfo'

const props = defineProps<{
  /** What the customer has from before. */
  initial: PaymentInfo
  /** The scenario the screen is shown in. */
  scenario: string
}>()

const deliveryOptions: VdRadioOption[] = [
  { value: 'email', label: 'E-post' },
  { value: 'efaktura', label: 'eFaktura' },
  { value: 'paper', label: 'Papir', description: '49 kr per faktura' },
]

function isDelivery(value: string | undefined): value is Delivery {
  return value === 'email' || value === 'efaktura' || value === 'paper'
}

const email = ref(props.initial.email)
const delivery = ref<string | undefined>(props.initial.delivery)

const emailError = ref<string | undefined>()
const saving = ref(false)
const saved = ref(false)
const saveError = ref('')

const emailField = useTemplateRef('emailField')

function validateEmail(value: string): string | undefined {
  if (value.trim() === '') return 'Skriv inn e-postadressen'
  if (!value.includes('@')) return 'Skriv en e-postadresse med @, for eksempel navn@example.no'
  return undefined
}

async function onSubmit() {
  if (saving.value) return

  // Hide earlier messages first, so a new message is announced even when its text is the same.
  saved.value = false
  saveError.value = ''

  emailError.value = validateEmail(email.value)
  if (emailError.value) {
    await nextTick()
    emailField.value?.focus()
    return
  }

  const info: PaymentInfo = {
    email: email.value.trim(),
    delivery: isDelivery(delivery.value) ? delivery.value : props.initial.delivery,
  }

  saving.value = true
  await nextTick()
  try {
    const result = await savePaymentInfo(info, props.scenario)
    if (result.ok) {
      email.value = info.email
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
        :error="emailError"
      />

      <VdRadioGroup
        v-model="delivery"
        legend="Hvordan vil du ha fakturaen?"
        name="delivery"
        :options="deliveryOptions"
      />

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

      <!-- Kept mounted and shown with `open`, so the live regions are in the page before a message is put in them. -->
      <VdAlert
        tone="success"
        announce="polite"
        :open="saved"
      >
        Betalingsinformasjonen er lagret.
      </VdAlert>
      <VdAlert
        tone="danger"
        announce="polite"
        :open="saveError !== ''"
      >
        {{ saveError }}
      </VdAlert>
    </VdStack>
  </form>
</template>
