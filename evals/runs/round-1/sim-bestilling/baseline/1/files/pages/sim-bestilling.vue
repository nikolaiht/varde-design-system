<script setup lang="ts">
import SimKvittering from '~/components/sim-bestilling/SimKvittering.vue'
import { orderSim, type SimOrder } from '~/data/sim-bestilling'

useHead({ title: 'Bestill nytt SIM' })

const scenario = useScenario()

type SimType = 'physical' | 'esim'
type FieldKey = 'name' | 'address' | 'postalCode' | 'city' | 'email'

const simOptions = [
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

const saving = ref(false)
const saveError = ref('')
const receivedOrder = ref<SimOrder | null>(null)

const fieldRefs: Partial<Record<FieldKey, { focus: () => void } | null>> = {}
function setFieldRef(key: FieldKey) {
  return (el: unknown) => {
    fieldRefs[key] = el as { focus: () => void } | null
  }
}

const simTypeModel = computed({
  get: () => simType.value,
  set: (value: string | undefined) => {
    if (value === 'physical' || value === 'esim') simType.value = value
  },
})

watch(simType, () => {
  for (const key of Object.keys(errors) as FieldKey[]) delete errors[key]
})

/** The fields shown for the chosen type, in the order they stand on the screen. */
const visibleFields = computed<FieldKey[]>(() =>
  simType.value === 'physical' ? ['name', 'address', 'postalCode', 'city'] : ['email'],
)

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

async function submit() {
  if (saving.value) return
  saveError.value = ''

  for (const key of Object.keys(errors) as FieldKey[]) delete errors[key]
  let firstInvalid: FieldKey | undefined
  for (const key of visibleFields.value) {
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

  const order: SimOrder = simType.value === 'physical'
    ? {
        type: 'physical',
        name: values.name.trim(),
        address: values.address.trim(),
        postalCode: values.postalCode.trim(),
        city: values.city.trim(),
      }
    : { type: 'esim', email: values.email.trim() }

  saving.value = true
  try {
    const result = await orderSim(order, scenario)
    if (result.ok) receivedOrder.value = order
    else saveError.value = result.message
  }
  finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="sim-bestilling">
    <VdStack gap="l">
      <VdHeading :level="1">
        Bestill nytt SIM
      </VdHeading>

      <SimKvittering
        v-if="receivedOrder"
        :order="receivedOrder"
      />

      <form
        v-else
        novalidate
        @submit.prevent="submit"
      >
        <VdStack gap="l">
          <VdRadioGroup
            v-model="simTypeModel"
            legend="Hvilken type SIM vil du ha?"
            :options="simOptions"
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
              autocomplete="address-line1"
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
            :open="saveError !== ''"
          >
            {{ saveError }}
          </VdAlert>

          <div>
            <VdButton
              variant="primary"
              type="submit"
              :loading="saving"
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
