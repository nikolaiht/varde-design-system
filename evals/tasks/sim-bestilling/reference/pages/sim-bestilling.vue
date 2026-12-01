<script setup lang="ts">
import { VdAlert, VdButton, VdHeading, VdRadioGroup, VdStack, VdText, VdTextField } from '@varde/vue'
import { orderSim } from '~/data/sim-bestilling'
import type { SimOrder } from '~/data/sim-bestilling'

const scenario = useScenario()

const TYPES = [
  { value: 'physical', label: 'Fysisk SIM' },
  { value: 'esim', label: 'eSIM' },
]

// The model of the group is any string. It only ever holds the value of one of the options.
const type = ref<string | undefined>('physical')
const name = ref('')
const address = ref('')
const postalCode = ref('')
const city = ref('')
const email = ref('')

type Field = 'name' | 'address' | 'postalCode' | 'city' | 'email'
const errors = ref<Partial<Record<Field, string>>>({})
/** The order that was received, or `undefined` while the form is shown. */
const ordered = ref<SimOrder>()
const sending = ref(false)
const failure = ref('')

const nameField = useTemplateRef('nameField')
const addressField = useTemplateRef('addressField')
const postalCodeField = useTemplateRef('postalCodeField')
const cityField = useTemplateRef('cityField')
const emailField = useTemplateRef('emailField')
const receipt = useTemplateRef<InstanceType<typeof VdHeading>>('receipt')

/** What is wrong with a postal code, or `undefined` when it is four digits. */
function postalCodeErrorOf(code: string): string | undefined {
  if (code === '') return 'Skriv inn postnummeret'
  if (!/^\d{4}$/.test(code)) return 'Postnummeret skal ha fire sifre'
  return undefined
}

/** What is wrong with an e-mail address, or `undefined` when it can be used. */
function emailErrorOf(value: string): string | undefined {
  if (value === '') return 'Skriv inn e-postadressen din'
  if (!value.includes('@')) return 'E-postadressen må inneholde @'
  return undefined
}

/** Checks the fields of an eSIM. Gives the order, or moves focus to the field and gives `undefined`. */
function checkedESim(): SimOrder | undefined {
  const order = { type: 'esim' as const, email: email.value.trim() }
  errors.value = { email: emailErrorOf(order.email) }
  if (errors.value.email === undefined) return order
  emailField.value?.focus()
  return undefined
}

/** Checks the fields of a SIM card that is sent. Gives the order, or moves focus to the first field that is wrong and gives `undefined`. */
function checkedPhysical(): SimOrder | undefined {
  const order = { type: 'physical' as const, name: name.value.trim(), address: address.value.trim(), postalCode: postalCode.value.trim(), city: city.value.trim() }
  errors.value = {
    name: order.name === '' ? 'Skriv inn navnet ditt' : undefined,
    address: order.address === '' ? 'Skriv inn gateadressen' : undefined,
    postalCode: postalCodeErrorOf(order.postalCode),
    city: order.city === '' ? 'Skriv inn poststedet' : undefined,
  }
  // In the order the fields stand in.
  const fields = [
    [errors.value.name, nameField.value],
    [errors.value.address, addressField.value],
    [errors.value.postalCode, postalCodeField.value],
    [errors.value.city, cityField.value],
  ] as const
  const wrong = fields.find(([error]) => error !== undefined)
  if (wrong === undefined) return order
  wrong[1]?.focus()
  return undefined
}

// The errors of one type say nothing of the fields of the other.
watch(type, () => {
  errors.value = {}
})

async function send() {
  // Closed first, so that a failure of the next try is read out again.
  failure.value = ''
  const order = type.value === 'esim' ? checkedESim() : checkedPhysical()
  if (order === undefined) return
  sending.value = true
  await nextTick()
  const result = await orderSim(order, scenario)
  sending.value = false
  if (!result.ok) {
    failure.value = result.message
    return
  }
  ordered.value = order
  // The form, and the button that had focus, are gone. Focus is moved to the heading of the
  // receipt, so that it is what a screen reader reads next.
  await nextTick()
  receipt.value?.focus()
}
</script>

<template>
  <VdStack
    class="sim-bestilling"
    gap="l"
  >
    <VdHeading :level="1">
      Bestill nytt SIM
    </VdHeading>
    <VdStack
      v-if="ordered"
      gap="s"
    >
      <VdHeading
        ref="receipt"
        :level="2"
      >
        Bestillingen er mottatt
      </VdHeading>
      <VdText v-if="ordered.type === 'physical'">
        Vi sender SIM-kortet til {{ ordered.address }}, {{ ordered.postalCode }} {{ ordered.city }}. Det kommer i posten innen fem virkedager.
      </VdText>
      <VdText v-else>
        Vi sender QR-koden til {{ ordered.email }}. Den kommer i løpet av noen minutter.
      </VdText>
    </VdStack>
    <form
      v-else
      novalidate
      @submit.prevent="send"
    >
      <VdStack gap="l">
        <VdRadioGroup
          v-model="type"
          legend="Hvilken type SIM vil du ha?"
          :options="TYPES"
          name="type"
        />
        <VdTextField
          v-if="type === 'esim'"
          ref="emailField"
          v-model="email"
          label="E-postadresse"
          description="Du får en QR-kode på e-post, som du skanner med mobilen."
          :error="errors.email"
          type="email"
          name="email"
          autocomplete="email"
          required
        />
        <VdStack
          v-else
          gap="m"
        >
          <VdTextField
            ref="nameField"
            v-model="name"
            label="Navn"
            :error="errors.name"
            name="name"
            autocomplete="name"
            required
          />
          <VdTextField
            ref="addressField"
            v-model="address"
            label="Gateadresse"
            :error="errors.address"
            name="address"
            autocomplete="address-line1"
            required
          />
          <VdTextField
            ref="postalCodeField"
            v-model="postalCode"
            label="Postnummer"
            :error="errors.postalCode"
            name="postal-code"
            autocomplete="postal-code"
            inputmode="numeric"
            required
          />
          <VdTextField
            ref="cityField"
            v-model="city"
            label="Poststed"
            :error="errors.city"
            name="city"
            autocomplete="address-level2"
            required
          />
        </VdStack>
        <!-- In the page from the start, closed, so that opening it is read out. -->
        <VdAlert
          tone="danger"
          announce="assertive"
          :open="failure !== ''"
        >
          {{ failure }}
        </VdAlert>
        <VdStack align="start">
          <VdButton
            variant="primary"
            type="submit"
            :loading="sending"
            loading-label="Sender"
          >
            Send bestillingen
          </VdButton>
        </VdStack>
      </VdStack>
    </form>
  </VdStack>
</template>

<style scoped>
.sim-bestilling {
  max-inline-size: var(--vd-size-content-max);
  padding: var(--vd-space-l);
}
</style>
