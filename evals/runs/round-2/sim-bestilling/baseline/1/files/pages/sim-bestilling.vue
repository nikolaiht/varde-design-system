<script setup lang="ts">
import { nextTick, reactive, ref, useTemplateRef, watch, type Ref } from 'vue'
import { orderSim, type SimOrder } from '~/data/sim-bestilling'

type SimType = SimOrder['type']
type FieldKey = 'name' | 'address' | 'postalCode' | 'city' | 'email'

const scenario = useScenario()

const simTypeOptions = [
  { value: 'physical', label: 'Fysisk SIM' },
  { value: 'esim', label: 'eSIM' },
]

const simType = ref<SimType>('physical')

const values = reactive<Record<FieldKey, string>>({
  name: '',
  address: '',
  postalCode: '',
  city: '',
  email: '',
})

const errors = reactive<Partial<Record<FieldKey, string>>>({})

const submitting = ref(false)
const saveError = ref('')
const receivedOrder = ref<SimOrder | null>(null)

type Focusable = { focus: () => void }

const fieldRefs: Record<FieldKey, Readonly<Ref<Focusable | null>>> = {
  name: useTemplateRef<Focusable>('name'),
  address: useTemplateRef<Focusable>('address'),
  postalCode: useTemplateRef<Focusable>('postalCode'),
  city: useTemplateRef<Focusable>('city'),
  email: useTemplateRef<Focusable>('email'),
}

/** The fields shown for each type of SIM, in the order they stand on the screen. */
const fieldsByType: Record<SimType, FieldKey[]> = {
  physical: ['name', 'address', 'postalCode', 'city'],
  esim: ['email'],
}

function onSimTypeChange(value: string | undefined) {
  if (value === 'physical' || value === 'esim') simType.value = value
}

// Errors belong to the fields of one type: when the type is changed, the other fields' messages go.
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

async function onSubmit() {
  if (submitting.value) return
  saveError.value = ''

  const fields = fieldsByType[simType.value]
  let firstInvalid: FieldKey | undefined
  for (const key of fields) {
    const message = validate(key)
    if (message) {
      errors[key] = message
      firstInvalid ??= key
    }
    else {
      delete errors[key]
    }
  }

  if (firstInvalid) {
    await nextTick()
    fieldRefs[firstInvalid].value?.focus()
    return
  }

  const order = buildOrder()
  submitting.value = true
  try {
    const result = await orderSim(order, scenario)
    if (result.ok) receivedOrder.value = order
    else saveError.value = result.message
  }
  finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="sim-bestilling">
    <VdStack gap="l">
      <VdHeading :level="1">
        Bestill nytt SIM
      </VdHeading>

      <SimBestillingKvittering
        v-if="receivedOrder"
        :order="receivedOrder"
      />

      <form
        v-else
        novalidate
        @submit.prevent="onSubmit"
      >
        <VdStack gap="l">
          <VdRadioGroup
            :model-value="simType"
            legend="Hvilken type SIM vil du ha?"
            :options="simTypeOptions"
            @update:model-value="onSimTypeChange"
          />

          <VdStack
            v-if="simType === 'physical'"
            gap="m"
          >
            <VdTextField
              ref="name"
              v-model="values.name"
              label="Navn"
              name="name"
              autocomplete="name"
              required
              :error="errors.name"
            />
            <VdTextField
              ref="address"
              v-model="values.address"
              label="Gateadresse"
              name="address"
              autocomplete="street-address"
              required
              :error="errors.address"
            />
            <VdTextField
              ref="postalCode"
              v-model="values.postalCode"
              label="Postnummer"
              name="postalCode"
              autocomplete="postal-code"
              required
              :error="errors.postalCode"
            />
            <VdTextField
              ref="city"
              v-model="values.city"
              label="Poststed"
              name="city"
              autocomplete="address-level2"
              required
              :error="errors.city"
            />
          </VdStack>

          <VdTextField
            v-else
            ref="email"
            v-model="values.email"
            label="E-postadresse"
            description="Du får en QR-kode på e-post, som du skanner med mobilen."
            type="email"
            name="email"
            autocomplete="email"
            required
            :error="errors.email"
          />

          <VdAlert
            tone="danger"
            announce="assertive"
            :open="saveError !== ''"
          >
            {{ saveError }}
          </VdAlert>

          <div>
            <VdButton
              variant="primary"
              type="submit"
              :loading="submitting"
              loading-label="Sender bestillingen"
            >
              Send bestillingen
            </VdButton>
          </div>
        </VdStack>
      </form>
    </VdStack>
  </div>
</template>

<style scoped>
.sim-bestilling {
  max-inline-size: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-xl) var(--vd-space-m);
}
</style>
