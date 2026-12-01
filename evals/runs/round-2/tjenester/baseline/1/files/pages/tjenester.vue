<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { getServices, setService, type Service } from '~/data/tjenester'

const scenario = useScenario()

const { data } = await useAsyncData(`tjenester-${scenario}`, () => getServices(scenario))
const services = ref<Service[]>(data.value ?? [])

type Message = { tone: 'success' | 'danger'; text: string }
const message = ref<Message | null>(null)
const lastMessage = ref<Message>({ tone: 'success', text: '' })

const switches = new Map<string, { focus: () => void }>()
function setSwitchRef(id: string, el: unknown) {
  if (el) switches.set(id, el as { focus: () => void })
  else switches.delete(id)
}

const pending = ref<Service | null>(null)
const dialogOpen = ref(false)

function priceText(service: Service): string {
  return service.pricePerMonth === 0 ? 'Inkludert' : `${service.pricePerMonth} kr/md.`
}

async function showMessage(next: Message | null) {
  message.value = null
  if (next === null) return
  // Let the live region empty first, so the same text is read out again.
  await nextTick()
  lastMessage.value = next
  message.value = next
}

/** The native switch already moved; bring it back to what the service is. */
async function resync(service: Service) {
  const actual = service.on
  service.on = !actual
  await nextTick()
  service.on = actual
}

async function save(service: Service, on: boolean) {
  message.value = null
  const result = await setService(service.id, on, scenario)
  if (result.ok) {
    service.on = on
    await showMessage({ tone: 'success', text: `${service.name} er slått ${on ? 'på' : 'av'}.` })
  }
  else {
    await resync(service)
    await showMessage({ tone: 'danger', text: result.message })
  }
}

function onSwitchClick(service: Service, event: MouseEvent) {
  if (service.pricePerMonth > 0 && !service.on) {
    // A service that costs money is only turned on once the customer has confirmed it.
    event.preventDefault()
    message.value = null
    pending.value = service
    dialogOpen.value = true
  }
}

function onSwitchChange(service: Service, on: boolean) {
  if (service.pricePerMonth > 0 && on) return
  void save(service, on)
}

function onConfirm() {
  const service = pending.value
  if (!service) return
  dialogOpen.value = false
  void save(service, true)
}

function onDialogClose() {
  const service = pending.value
  dialogOpen.value = false
  pending.value = null
  if (service) {
    void nextTick(() => switches.get(service.id)?.focus())
  }
}
</script>

<template>
  <VdStack
    gap="l"
    class="tjenester"
  >
    <VdHeading :level="1">
      Tilleggstjenester
    </VdHeading>

    <VdAlert
      announce="polite"
      :open="message !== null"
      :tone="(message ?? lastMessage).tone"
    >
      {{ message?.text }}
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
          @click="onSwitchClick(service, $event)"
          @update:model-value="onSwitchChange(service, $event)"
        />
      </li>
    </VdStack>

    <TjenesterBekreftTjeneste
      v-if="pending"
      v-model:open="dialogOpen"
      :service="pending"
      @confirm="onConfirm"
      @close="onDialogClose"
    />
  </VdStack>
</template>

<style scoped>
.tjenester {
  max-inline-size: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-xl) var(--vd-space-m);
}

.tjenester__liste {
  margin: 0;
  padding: 0;
  list-style: none;
}
</style>
