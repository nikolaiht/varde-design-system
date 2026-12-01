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
const fieldRefs = {
  name: nameField,
  address: addressField,
  postalCode: postalCodeField,
  city: cityField,
  email: emailField,
}

const receiptHeading = useTemplateRef<InstanceType<typeof VdHeading>>('receiptHeading')

const submitting = ref(false)
const saveError = ref('')
const saveErrorOpen = ref(false)
const sentOrder = ref<SimOrder>()

// Bytter kunden type, hører feilene til de andre feltene ikke lenger til skjermen.
watch(simType, () => {
  for (const key of Object.keys(errors) as FieldKey[]) delete errors[key]
})

function validate(): FieldKey[] {
  const checks: [FieldKey, string | undefined][] = simType.value === 'physical'
    ? [
        ['name', values.name.trim() ? undefined : 'Skriv inn navnet ditt'],
        ['address', values.address.trim() ? undefined : 'Skriv inn gateadressen'],
        [
          'postalCode',
          !values.postalCode.trim()
            ? 'Skriv inn postnummeret'
            : /^\d{4}$/.test(values.postalCode.trim()) ? undefined : 'Postnummeret skal ha fire sifre',
        ],
        ['city', values.city.trim() ? undefined : 'Skriv inn poststedet'],
      ]
    : [
        [
          'email',
          !values.email.trim()
            ? 'Skriv inn e-postadressen din'
            : values.email.includes('@') ? undefined : 'E-postadressen må inneholde @',
        ],
      ]

  for (const key of Object.keys(errors) as FieldKey[]) delete errors[key]
  const invalid: FieldKey[] = []
  for (const [key, message] of checks) {
    if (message) {
      errors[key] = message
      invalid.push(key)
    }
  }
  return invalid
}

async function submit(): Promise<void> {
  saveErrorOpen.value = false

  const invalid = validate()
  if (invalid.length > 0) {
    await nextTick()
    fieldRefs[invalid[0]!].value?.focus()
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

  submitting.value = true
  try {
    const result = await orderSim(order, scenario)
    if (result.ok) {
      sentOrder.value = order
      await nextTick()
      receiptHeading.value?.focus()
    }
    else {
      saveError.value = result.message
      // Lukket først og åpnet etter neste tick, så meldingen leses opp også ved et nytt forsøk.
      await nextTick()
      saveErrorOpen.value = true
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
        :open="saveErrorOpen"
      >
        {{ saveError }}
      </VdAlert>

      <form
        v-if="!sentOrder"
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
              required
              :error="errors.name"
            />
            <VdTextField
              ref="addressField"
              v-model="values.address"
              label="Gateadresse"
              name="address"
              autocomplete="street-address"
              required
              :error="errors.address"
            />
            <VdTextField
              ref="postalCodeField"
              v-model="values.postalCode"
              label="Postnummer"
              name="postal-code"
              autocomplete="postal-code"
              inputmode="numeric"
              maxlength="4"
              required
              :error="errors.postalCode"
            />
            <VdTextField
              ref="cityField"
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
            ref="emailField"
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
              type="submit"
              variant="primary"
              :loading="submitting"
              loading-label="Sender"
            >
              Send bestillingen
            </VdButton>
          </div>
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
        <template v-if="sentOrder.type === 'physical'">
          <VdText>Vi sender SIM-kortet til {{ sentOrder.address }}, {{ sentOrder.postalCode }} {{ sentOrder.city }}.</VdText>
          <VdText>Det kommer i posten innen fem virkedager.</VdText>
        </template>
        <template v-else>
          <VdText>Vi sender QR-koden til {{ sentOrder.email }}.</VdText>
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
