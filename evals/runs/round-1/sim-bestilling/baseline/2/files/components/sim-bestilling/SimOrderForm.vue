<script setup lang="ts">
import type { SimOrder } from '~/data/sim-bestilling'

type SimType = SimOrder['type']
type FieldKey = 'name' | 'address' | 'postalCode' | 'city' | 'email'
type Focusable = { focus: () => void }

const props = defineProps<{
  /** The message of an order that did not go through, or an empty string. */
  saveError: string
  /** An order is under way. */
  pending: boolean
}>()

const emit = defineEmits<{ submit: [order: SimOrder] }>()

const simType = ref<SimType>('physical')
const typeOptions = [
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

const fieldRefs: Partial<Record<FieldKey, Focusable | null>> = {}
function setFieldRef(key: FieldKey) {
  return (el: unknown) => {
    fieldRefs[key] = (el as Focusable | null) ?? null
  }
}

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

function onSubmit() {
  if (props.pending) return

  const shown = fieldsByType[simType.value]
  for (const key of Object.keys(errors) as FieldKey[]) delete errors[key]

  let firstInvalid: FieldKey | undefined
  for (const key of shown) {
    const message = validate(key)
    if (message) {
      errors[key] = message
      firstInvalid ??= key
    }
  }

  if (firstInvalid) {
    const key = firstInvalid
    nextTick(() => fieldRefs[key]?.focus())
    return
  }

  const order: SimOrder = simType.value === 'physical'
    ? {
        type: 'physical',
        name: values.name.trim(),
        address: values.address.trim(),
        postalCode: values.postalCode.trim(),
        city: values.city.trim(),
      }
    : { type: 'esim', email: values.email.trim() }

  emit('submit', order)
}
</script>

<template>
  <form
    novalidate
    @submit.prevent="onSubmit"
  >
    <VdStack gap="l">
      <VdRadioGroup
        v-model="simType"
        legend="Hvilken type SIM vil du ha?"
        :options="typeOptions"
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
          name="postalCode"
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

      <VdStack
        v-else
        gap="m"
      >
        <VdTextField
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
      </VdStack>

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
          :loading="pending"
          loading-label="Sender bestillingen"
        >
          Send bestillingen
        </VdButton>
      </div>
    </VdStack>
  </form>
</template>
