<script setup lang="ts">
import { nextTick, reactive, ref, watch } from 'vue'
import { orderSim, type SimOrder } from '~/data/sim-bestilling'

type SimType = 'physical' | 'esim'
type FieldKey = 'name' | 'address' | 'postalCode' | 'city' | 'email'

interface Focusable { focus: () => void }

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

const fieldRefs: Partial<Record<FieldKey, Focusable | null>> = {}
function setFieldRef(key: FieldKey) {
  return (el: unknown) => {
    fieldRefs[key] = el as Focusable | null
  }
}
const receipt = ref<Focusable | null>(null)

function onSimTypeChange(value: string | undefined) {
  if (value === 'physical' || value === 'esim') simType.value = value
}

// Errors of fields that are no longer shown should not come back when the customer switches back.
watch(simType, () => {
  for (const key of Object.keys(errors) as FieldKey[]) delete errors[key]
})

const fieldsByType: Record<SimType, FieldKey[]> = {
  physical: ['name', 'address', 'postalCode', 'city'],
  esim: ['email'],
}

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

async function onSubmit() {
  if (submitting.value) return

  const shown = fieldsByType[simType.value]
  let firstInvalid: FieldKey | undefined
  for (const key of Object.keys(errors) as FieldKey[]) delete errors[key]
  for (const key of shown) {
    const message = validate(key)
    if (message) {
      errors[key] = message
      firstInvalid ??= key
    }
  }

  if (firstInvalid) {
    await nextTick()
    fieldRefs[firstInvalid]?.focus()
    return
  }

  // Close the alert first, so the same message is announced again on a new failure.
  saveError.value = ''
  submitting.value = true
  const order = buildOrder()
  try {
    const result = await orderSim(order, scenario)
    if (result.ok) {
      receivedOrder.value = order
      await nextTick()
      receipt.value?.focus()
    }
    else {
      await nextTick()
      saveError.value = result.message
    }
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

      <VdAlert
        tone="danger"
        announce="assertive"
        :open="!!saveError"
      >
        {{ saveError }}
      </VdAlert>

      <SimBestillingSimKvittering
        v-if="receivedOrder"
        ref="receipt"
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
              :ref="setFieldRef('name')"
              v-model="values.name"
              label="Navn"
              name="name"
              autocomplete="name"
              required
              :error="errors.name"
            />
            <VdTextField
              :ref="setFieldRef('address')"
              v-model="values.address"
              label="Gateadresse"
              name="address"
              autocomplete="street-address"
              required
              :error="errors.address"
            />
            <VdTextField
              :ref="setFieldRef('postalCode')"
              v-model="values.postalCode"
              label="Postnummer"
              name="postal-code"
              autocomplete="postal-code"
              required
              :error="errors.postalCode"
            />
            <VdTextField
              :ref="setFieldRef('city')"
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
            :ref="setFieldRef('email')"
            v-model="values.email"
            label="E-postadresse"
            description="Du får en QR-kode på e-post, som du skanner med mobilen."
            type="email"
            name="email"
            autocomplete="email"
            required
            :error="errors.email"
          />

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
