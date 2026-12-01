<script setup lang="ts">
import { VdAlert, VdButton, VdHeading, VdRadioGroup, VdStack, VdText, VdTextField } from '@varde/vue'
import { nextTick, reactive, ref, useTemplateRef, watch } from 'vue'
import { orderSim, type SimOrder } from '~/data/sim-bestilling'

type SimType = 'physical' | 'esim'
type FieldKey = 'name' | 'address' | 'postalCode' | 'city' | 'email'

const scenario = useScenario()

const simType = ref<SimType>('physical')
const simOptions = [
  { value: 'physical', label: 'Fysisk SIM' },
  { value: 'esim', label: 'eSIM' },
]

const values = reactive<Record<FieldKey, string>>({
  name: '',
  address: '',
  postalCode: '',
  city: '',
  email: '',
})
const errors = reactive<Partial<Record<FieldKey, string>>>({})

const nameField = useTemplateRef<InstanceType<typeof VdTextField>>('nameField')
const addressField = useTemplateRef<InstanceType<typeof VdTextField>>('addressField')
const postalCodeField = useTemplateRef<InstanceType<typeof VdTextField>>('postalCodeField')
const cityField = useTemplateRef<InstanceType<typeof VdTextField>>('cityField')
const emailField = useTemplateRef<InstanceType<typeof VdTextField>>('emailField')
const receiptHeading = useTemplateRef<InstanceType<typeof VdHeading>>('receiptHeading')

const fieldRefs = {
  name: nameField,
  address: addressField,
  postalCode: postalCodeField,
  city: cityField,
  email: emailField,
}

const submitting = ref(false)
const saveError = ref('')
const showSaveError = ref(false)
const placedOrder = ref<SimOrder | null>(null)

function clearErrors(): void {
  for (const key of Object.keys(errors) as FieldKey[]) delete errors[key]
}

// The fields of the other type are gone from the screen, and so are their errors.
watch(simType, () => {
  clearErrors()
})

function validate(): FieldKey[] {
  clearErrors()
  const invalid: FieldKey[] = []
  const fail = (key: FieldKey, message: string): void => {
    errors[key] = message
    invalid.push(key)
  }

  if (simType.value === 'physical') {
    if (!values.name.trim()) fail('name', 'Skriv inn navnet ditt')
    if (!values.address.trim()) fail('address', 'Skriv inn gateadressen')
    const postalCode = values.postalCode.trim()
    if (!postalCode) fail('postalCode', 'Skriv inn postnummeret')
    else if (!/^\d{4}$/.test(postalCode)) fail('postalCode', 'Postnummeret skal ha fire sifre')
    if (!values.city.trim()) fail('city', 'Skriv inn poststedet')
  }
  else {
    const email = values.email.trim()
    if (!email) fail('email', 'Skriv inn e-postadressen din')
    else if (!email.includes('@')) fail('email', 'E-postadressen må inneholde @')
  }
  return invalid
}

function buildOrder(): SimOrder {
  if (simType.value === 'physical') {
    return {
      type: 'physical',
      name: values.name.trim(),
      address: values.address.trim(),
      postalCode: values.postalCode.trim(),
      city: values.city.trim(),
    }
  }
  return { type: 'esim', email: values.email.trim() }
}

async function submit(): Promise<void> {
  if (submitting.value) return
  showSaveError.value = false

  const invalid = validate()
  if (invalid.length > 0) {
    await nextTick()
    fieldRefs[invalid[0]!].value?.focus()
    return
  }

  submitting.value = true
  const order = buildOrder()
  try {
    const result = await orderSim(order, scenario)
    if (result.ok) {
      placedOrder.value = order
      await nextTick()
      receiptHeading.value?.focus()
    }
    else {
      saveError.value = result.message
      // Closed first, so that the same message is announced again on a new attempt.
      await nextTick()
      showSaveError.value = true
    }
  }
  finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="sim-bestilling">
    <VdStack gap="xl">
      <VdHeading :level="1">
        Bestill nytt SIM
      </VdHeading>

      <VdAlert
        tone="danger"
        announce="assertive"
        :open="showSaveError"
      >
        {{ saveError }}
      </VdAlert>

      <form
        v-if="!placedOrder"
        novalidate
        @submit.prevent="submit"
      >
        <VdStack gap="l">
          <VdRadioGroup
            v-model="simType"
            legend="Hvilken type SIM vil du ha?"
            :options="simOptions"
            name="sim-type"
          />

          <VdStack
            v-if="simType === 'physical'"
            gap="m"
          >
            <VdTextField
              ref="nameField"
              v-model="values.name"
              label="Navn"
              name="name"
              autocomplete="name"
              :error="errors.name"
              required
            />
            <VdTextField
              ref="addressField"
              v-model="values.address"
              label="Gateadresse"
              name="address"
              autocomplete="street-address"
              :error="errors.address"
              required
            />
            <VdTextField
              ref="postalCodeField"
              v-model="values.postalCode"
              label="Postnummer"
              name="postal-code"
              autocomplete="postal-code"
              inputmode="numeric"
              maxlength="4"
              :error="errors.postalCode"
              required
            />
            <VdTextField
              ref="cityField"
              v-model="values.city"
              label="Poststed"
              name="city"
              autocomplete="address-level2"
              :error="errors.city"
              required
            />
          </VdStack>

          <VdStack
            v-else
            gap="m"
          >
            <VdTextField
              ref="emailField"
              v-model="values.email"
              label="E-postadresse"
              description="Du får en QR-kode på e-post, som du skanner med mobilen."
              type="email"
              name="email"
              autocomplete="email"
              :error="errors.email"
              required
            />
          </VdStack>

          <VdStack align="start">
            <VdButton
              type="submit"
              variant="primary"
              :loading="submitting"
              loading-label="Sender"
            >
              Send bestillingen
            </VdButton>
          </VdStack>
        </VdStack>
      </form>

      <VdStack
        v-else
        as="section"
        gap="s"
        aria-labelledby="sim-kvittering"
      >
        <VdHeading
          id="sim-kvittering"
          ref="receiptHeading"
          :level="2"
        >
          Bestillingen er mottatt
        </VdHeading>
        <template v-if="placedOrder.type === 'physical'">
          <VdText>Vi sender SIM-kortet til {{ placedOrder.address }}, {{ placedOrder.postalCode }} {{ placedOrder.city }}.</VdText>
          <VdText>Det kommer i posten innen fem virkedager.</VdText>
        </template>
        <template v-else>
          <VdText>Vi sender QR-koden til {{ placedOrder.email }}.</VdText>
          <VdText>Den kommer i løpet av noen minutter.</VdText>
        </template>
      </VdStack>
    </VdStack>
  </div>
</template>

<style scoped>
.sim-bestilling {
  max-inline-size: var(--vd-size-content-max);
  padding: var(--vd-space-m);
}
</style>
