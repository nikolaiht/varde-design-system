<script setup lang="ts">
import { getServices, setService, type Service } from '~/data/tjenester'

useHead({ title: 'Tilleggstjenester' })

const scenario = useScenario()

const { data } = await useAsyncData(`tjenester-${scenario}`, () => getServices(scenario))

/** The services as the customer has them now. `setService` does not remember, so the screen does. */
const services = ref<Service[]>((data.value ?? []).map((service) => ({ ...service })))

/** The service that is being saved; no other change starts until it is done. */
const savingId = ref<string | null>(null)

/** The service that costs money and is waiting for the customer to confirm it. */
const confirming = ref<Service | null>(null)

/** The message about the last change: what was turned on or off, or why it could not be saved. */
const success = ref('')
const failure = ref('')

const switches = new Map<string, { focus: () => void }>()

function setSwitchRef(id: string, el: unknown) {
  if (el) switches.set(id, el as { focus: () => void })
  else switches.delete(id)
}

function priceText(service: Service): string {
  return service.pricePerMonth === 0 ? 'Inkludert' : `${service.pricePerMonth} kr/md.`
}

function clearMessages() {
  success.value = ''
  failure.value = ''
}

async function save(service: Service, on: boolean) {
  savingId.value = service.id
  clearMessages()
  // Let the empty live regions reach the page first, so the same text is read out again.
  await nextTick()
  try {
    const result = await setService(service.id, on, scenario)
    if (result.ok) {
      service.on = on
      success.value = `${service.name} er slått ${on ? 'på' : 'av'}.`
    }
    else {
      failure.value = result.message
    }
  }
  finally {
    savingId.value = null
  }
}

/**
 * The switch never changes by itself: the click is stopped, and the switch follows `service.on`,
 * which changes only when `setService` has saved the change.
 */
function onToggle(service: Service, event: MouseEvent) {
  event.preventDefault()
  if (savingId.value !== null || confirming.value !== null) return

  const on = !service.on
  if (on && service.pricePerMonth > 0) {
    clearMessages()
    confirming.value = service
    return
  }
  void save(service, on)
}

async function focusSwitch(id: string) {
  await nextTick()
  switches.get(id)?.focus()
}

function onCancel() {
  const service = confirming.value
  if (!service) return
  confirming.value = null
  void focusSwitch(service.id)
}

async function onConfirm() {
  const service = confirming.value
  if (!service) return
  confirming.value = null
  void focusSwitch(service.id)
  await save(service, true)
}
</script>

<template>
  <VdStack gap="l">
    <VdHeading :level="1">
      Tilleggstjenester
    </VdHeading>

    <VdAlert
      tone="success"
      announce="polite"
      :open="success !== ''"
    >
      {{ success }}
    </VdAlert>
    <VdAlert
      tone="danger"
      announce="assertive"
      :open="failure !== ''"
    >
      {{ failure }}
    </VdAlert>

    <VdStack
      as="ul"
      gap="m"
      class="tjenester__liste"
    >
      <li
        v-for="service in services"
        :key="service.id"
      >
        <VdSwitch
          :ref="(el) => setSwitchRef(service.id, el)"
          :model-value="service.on"
          :label="service.name"
          :description="priceText(service)"
          @click="(event: MouseEvent) => onToggle(service, event)"
        />
      </li>
    </VdStack>

    <TjenesterBekreftelse
      v-if="confirming"
      :service="confirming"
      @cancel="onCancel"
      @confirm="onConfirm"
    />
  </VdStack>
</template>

<style scoped>
.tjenester__liste {
  margin: 0;
  padding: 0;
  list-style: none;
}
</style>
