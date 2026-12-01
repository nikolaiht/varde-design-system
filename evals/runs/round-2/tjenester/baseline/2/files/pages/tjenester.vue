<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { getServices, setService, type Service } from '~/data/tjenester'

const scenario = useScenario()

const { data } = await useAsyncData(`tjenester-${scenario}`, () => getServices(scenario))

/** The services as the customer has them now, kept here since `setService` does not remember a change. */
const services = ref<Service[]>((data.value ?? []).map((service) => ({ ...service })))

/** The ids of the services that are being saved, so a second click waits for the first. */
const saving = ref(new Set<string>())

/** The message about the last change, or nothing. */
const message = ref<{ tone: 'success' | 'danger'; text: string } | null>(null)

const switches = new Map<string, { focus: () => void }>()

function setSwitchRef(id: string, el: unknown) {
  if (el && typeof (el as { focus?: unknown }).focus === 'function') switches.set(id, el as { focus: () => void })
  else switches.delete(id)
}

function formatKroner(amount: number): string {
  return new Intl.NumberFormat('nb-NO', { maximumFractionDigits: 0 }).format(amount)
}

function priceText(service: Service): string {
  return service.pricePerMonth === 0 ? 'Inkludert' : `${formatKroner(service.pricePerMonth)} kr/md.`
}

async function clearMessage() {
  message.value = null
  await nextTick()
}

async function save(service: Service, on: boolean) {
  saving.value.add(service.id)
  try {
    await clearMessage()
    const result = await setService(service.id, on, scenario)
    if (result.ok) {
      service.on = on
      message.value = { tone: 'success', text: `${service.name} er slått ${on ? 'på' : 'av'}.` }
    }
    else {
      message.value = { tone: 'danger', text: result.message }
    }
  }
  finally {
    saving.value.delete(service.id)
  }
}

/** The paid service the customer is asked to confirm, or nothing while no question is asked. */
const confirming = ref<Service | null>(null)
const dialogOpen = ref(false)
let confirmed = false

function onSwitchClick(service: Service, event: MouseEvent) {
  // The switch shows what is saved: it changes only once the change is saved.
  event.preventDefault()
  if (saving.value.has(service.id)) return
  const on = !service.on
  if (on && service.pricePerMonth > 0) {
    confirmed = false
    void clearMessage()
    confirming.value = service
    dialogOpen.value = true
    return
  }
  void save(service, on)
}

function cancel() {
  confirmed = false
  dialogOpen.value = false
}

function confirm() {
  confirmed = true
  dialogOpen.value = false
}

/** The dialog is closed: by an answer, by the close button or by Escape, which all cancel but «Slå på». */
function onDialogClose() {
  const service = confirming.value
  const turnOn = confirmed
  confirmed = false
  dialogOpen.value = false
  confirming.value = null
  if (!service) return
  void nextTick(() => switches.get(service.id)?.focus())
  if (turnOn) void save(service, true)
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
        />
      </li>
    </VdStack>

    <VdDialog
      v-if="confirming"
      v-model:open="dialogOpen"
      :title="`Slå på ${confirming.name}?`"
      size="s"
      @close="onDialogClose"
    >
      <VdStack gap="s">
        <VdText>
          {{ confirming.name }} koster {{ formatKroner(confirming.pricePerMonth) }} kr/md.
        </VdText>
        <VdText>
          Beløpet kommer på fakturaen fra og med neste måned.
        </VdText>
      </VdStack>
      <template #actions>
        <VdButton
          variant="secondary"
          autofocus
          @click="cancel"
        >
          Avbryt
        </VdButton>
        <VdButton
          variant="primary"
          @click="confirm"
        >
          Slå på
        </VdButton>
      </template>
    </VdDialog>
  </VdStack>
</template>

<style scoped>
.tjenester__liste {
  margin: 0;
  padding: 0;
  list-style: none;
}
</style>
