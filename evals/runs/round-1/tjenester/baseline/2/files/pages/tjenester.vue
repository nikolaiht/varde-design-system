<script setup lang="ts">
import { getServices, setService, type Service } from '~/data/tjenester'

useHead({ title: 'Tilleggstjenester' })

const scenario = useScenario()

const { data } = await useAsyncData(`tjenester-${scenario}`, () => getServices(scenario))

/** Tjenestene slik kunden har dem nå. `setService` husker ingenting, så skjermen holder rede på endringene selv. */
const services = ref<Service[]>(data.value ? data.value.map((service) => ({ ...service })) : [])

/** Beskjeden om den siste endringen. */
const message = ref<{ tone: 'success' | 'danger'; text: string } | null>(null)

/** Tjenesten kunden blir bedt om å bekrefte. */
const pending = ref<Service | null>(null)

/** Tjenestene som lagres akkurat nå. */
const saving = ref(new Set<string>())

type Focusable = { focus: () => void }
const switches = new Map<string, Focusable>()

function setSwitchRef(id: string, el: unknown) {
  if (el) switches.set(id, el as Focusable)
  else switches.delete(id)
}

function priceText(service: Service): string {
  return service.pricePerMonth === 0 ? 'Inkludert' : `${service.pricePerMonth} kr/md.`
}

async function onToggle(event: MouseEvent, service: Service) {
  // Bryteren endres først når lagringen har gått bra: hindre at den slår om av seg selv.
  event.preventDefault()
  if (saving.value.has(service.id) || pending.value) return

  const on = !service.on
  message.value = null

  if (on && service.pricePerMonth > 0) {
    pending.value = service
    return
  }

  await nextTick()
  await save(service, on)
}

async function save(service: Service, on: boolean) {
  saving.value.add(service.id)
  try {
    const result = await setService(service.id, on, scenario)
    if (result.ok) {
      service.on = on
      message.value = { tone: 'success', text: `${service.name} er slått ${on ? 'på' : 'av'}.` }
    } else {
      message.value = { tone: 'danger', text: result.message }
    }
  } finally {
    saving.value.delete(service.id)
  }
}

function closeDialog(): Service | null {
  const service = pending.value
  pending.value = null
  if (service) {
    nextTick(() => switches.get(service.id)?.focus())
  }
  return service
}

function onCancel() {
  closeDialog()
}

async function onConfirm() {
  const service = closeDialog()
  if (service) await save(service, true)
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
      :open="message?.tone === 'success'"
    >
      {{ message?.tone === 'success' ? message.text : '' }}
    </VdAlert>
    <VdAlert
      tone="danger"
      announce="polite"
      :open="message?.tone === 'danger'"
    >
      {{ message?.tone === 'danger' ? message.text : '' }}
    </VdAlert>

    <VdCard>
      <VdStack
        as="ul"
        gap="l"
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
            @click="onToggle($event, service)"
          />
        </li>
      </VdStack>
    </VdCard>

    <TjenesterBekreftelse
      v-if="pending"
      :service="pending"
      @cancel="onCancel"
      @confirm="onConfirm"
    />
  </VdStack>
</template>
