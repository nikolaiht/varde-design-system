<script setup lang="ts">
import { VdAlert, VdButton, VdHeading, VdRadioGroup, VdStack, VdText, VdTextField } from '@varde/vue'
import { nextTick, reactive, ref, useTemplateRef, watch } from 'vue'
import { orderSim, type SimOrder } from '~/data/sim-bestilling'

type SimType = 'physical' | 'esim'
type FieldKey = 'name' | 'address' | 'postalCode' | 'city' | 'email'
type FieldRef = InstanceType<typeof VdTextField> | null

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
const errors = reactive<Record<FieldKey, string>>({
  name: '',
  address: '',
  postalCode: '',
  city: '',
  email: '',
})

const fieldRefs: Record<FieldKey, Readonly<{ value: FieldRef }>> = {
  name: useTemplateRef<InstanceType<typeof VdTextField>>('nameField'),
  address: useTemplateRef<InstanceType<typeof VdTextField>>('addressField'),
  postalCode: useTemplateRef<InstanceType<typeof VdTextField>>('postalCodeField'),
  city: useTemplateRef<InstanceType<typeof VdTextField>>('cityField'),
  email: useTemplateRef<InstanceType<typeof VdTextField>>('emailField'),
}
const receiptHeading = useTemplateRef<InstanceType<typeof VdHeading>>('receiptHeading')

const sending = ref(false)
const saveError = ref('')
const placedOrder = ref<SimOrder | null>(null)

function clearErrors(): void {
  for (const key of Object.keys(errors) as FieldKey[]) errors[key] = ''
}

// The fields of the type that is not chosen are gone, and so are their errors.
watch(simType, clearErrors)

function validate(): FieldKey[] {
  clearErrors()
  if (simType.value === 'physical') {
    if (!values.name.trim()) errors.name = 'Skriv inn navnet ditt'
    if (!values.address.trim()) errors.address = 'Skriv inn gateadressen'
    const postalCode = values.postalCode.trim()
    if (!postalCode) errors.postalCode = 'Skriv inn postnummeret'
    else if (!/^\d{4}$/.test(postalCode)) errors.postalCode = 'Postnummeret skal ha fire sifre'
    if (!values.city.trim()) errors.city = 'Skriv inn poststedet'
    return (['name', 'address', 'postalCode', 'city'] as const).filter(key => errors[key])
  }
  const email = values.email.trim()
  if (!email) errors.email = 'Skriv inn e-postadressen din'
  else if (!email.includes('@')) errors.email = 'E-postadressen må inneholde @'
  return errors.email ? ['email'] : []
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
  saveError.value = ''
  const invalid = validate()
  const first = invalid[0]
  if (first) {
    fieldRefs[first].value?.focus()
    return
  }

  const order = buildOrder()
  sending.value = true
  try {
    const result = await orderSim(order, scenario)
    if (result.ok) {
      placedOrder.value = order
      await nextTick()
      receiptHeading.value?.focus()
    }
    else {
      // Cleared above and set after a tick, so the same message is read out again on a new try.
      await nextTick()
      saveError.value = result.message
    }
  }
  finally {
    sending.value = false
  }
}
</script>

<template>
  <div class="sim-order">
    <VdStack gap="xl">
      <VdHeading :level="1">
        Bestill nytt SIM
      </VdHeading>

      <VdStack
        v-if="placedOrder"
        gap="s"
      >
        <VdHeading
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

      <VdStack
        v-else
        gap="l"
      >
        <VdAlert
          tone="danger"
          announce="assertive"
          :open="Boolean(saveError)"
        >
          {{ saveError }}
        </VdAlert>

        <form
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
                :error="errors.name || undefined"
                required
              />
              <VdTextField
                ref="addressField"
                v-model="values.address"
                label="Gateadresse"
                name="address"
                autocomplete="address-line1"
                :error="errors.address || undefined"
                required
              />
              <VdTextField
                ref="postalCodeField"
                v-model="values.postalCode"
                label="Postnummer"
                name="postal-code"
                autocomplete="postal-code"
                inputmode="numeric"
                :error="errors.postalCode || undefined"
                required
              />
              <VdTextField
                ref="cityField"
                v-model="values.city"
                label="Poststed"
                name="city"
                autocomplete="address-level2"
                :error="errors.city || undefined"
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
              :error="errors.email || undefined"
              required
            />

            <div>
              <VdButton
                type="submit"
                variant="primary"
                :loading="sending"
                loading-label="Sender"
              >
                Send bestillingen
              </VdButton>
            </div>
          </VdStack>
        </form>
      </VdStack>
    </VdStack>
  </div>
</template>

<style scoped>
.sim-order {
  max-inline-size: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-xl) var(--vd-space-m);
}
</style>
