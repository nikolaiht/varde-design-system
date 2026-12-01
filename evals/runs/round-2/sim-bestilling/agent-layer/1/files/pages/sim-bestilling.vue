<script setup lang="ts">
import { VdAlert, VdButton, VdHeading, VdRadioGroup, VdStack, VdText, VdTextField } from '@varde/vue'
import { computed, nextTick, reactive, ref, useTemplateRef, watch } from 'vue'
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

const visibleFields = computed<FieldKey[]>(() =>
  simType.value === 'physical' ? ['name', 'address', 'postalCode', 'city'] : ['email'],
)

const sending = ref(false)
const saveError = ref('')
const submitted = ref<SimOrder | null>(null)

// Fields that are not shown are not checked, so their errors go with them.
watch(simType, () => {
  for (const key of Object.keys(errors) as FieldKey[]) delete errors[key]
})

function validate(key: FieldKey): string | undefined {
  const value = values[key].trim()
  switch (key) {
    case 'name':
      return value ? undefined : 'Skriv inn navnet ditt'
    case 'address':
      return value ? undefined : 'Skriv inn gateadressen'
    case 'postalCode':
      if (!value) return 'Skriv inn postnummeret'
      return /^\d{4}$/.test(value) ? undefined : 'Postnummeret skal ha fire sifre'
    case 'city':
      return value ? undefined : 'Skriv inn poststedet'
    case 'email':
      if (!value) return 'Skriv inn e-postadressen din'
      return value.includes('@') ? undefined : 'E-postadressen må inneholde @'
  }
}

function buildOrder(): SimOrder {
  if (simType.value === 'esim') return { type: 'esim', email: values.email.trim() }
  return {
    type: 'physical',
    name: values.name.trim(),
    address: values.address.trim(),
    postalCode: values.postalCode.trim(),
    city: values.city.trim(),
  }
}

async function submit(): Promise<void> {
  let firstInvalid: FieldKey | undefined
  for (const key of visibleFields.value) {
    const error = validate(key)
    errors[key] = error
    if (error && !firstInvalid) firstInvalid = key
  }
  if (firstInvalid) {
    fieldRefs[firstInvalid].value?.focus()
    return
  }

  // Close the alert first, so that a repeated failure is announced again.
  saveError.value = ''
  sending.value = true
  const order = buildOrder()
  const result = await orderSim(order, scenario)
  sending.value = false

  if (!result.ok) {
    await nextTick()
    saveError.value = result.message
    return
  }

  submitted.value = order
  await nextTick()
  receiptHeading.value?.focus()
}
</script>

<template>
  <div class="sim-bestilling">
    <VdStack gap="xl">
      <VdHeading :level="1">
        Bestill nytt SIM
      </VdHeading>

      <VdStack
        v-if="submitted"
        gap="s"
      >
        <VdHeading
          ref="receiptHeading"
          :level="2"
        >
          Bestillingen er mottatt
        </VdHeading>
        <template v-if="submitted.type === 'physical'">
          <VdText>Vi sender SIM-kortet til {{ submitted.address }}, {{ submitted.postalCode }} {{ submitted.city }}.</VdText>
          <VdText>Det kommer i posten innen fem virkedager.</VdText>
        </template>
        <template v-else>
          <VdText>Vi sender QR-koden til {{ submitted.email }}.</VdText>
          <VdText>Den kommer i løpet av noen minutter.</VdText>
        </template>
      </VdStack>

      <form
        v-else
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

          <VdTextField
            v-else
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
              :loading="sending"
              loading-label="Sender"
            >
              Send bestillingen
            </VdButton>
          </VdStack>
        </VdStack>
      </form>
    </VdStack>
  </div>
</template>

<style scoped>
.sim-bestilling {
  max-inline-size: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-3xl) var(--vd-space-m);
}
</style>
