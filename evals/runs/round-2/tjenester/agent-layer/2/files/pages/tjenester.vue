<script setup lang="ts">
import { VdAlert, VdButton, VdDialog, VdHeading, VdStack, VdSwitch, VdText } from '@varde/vue'
import { nextTick, ref } from 'vue'
import { getServices, setService, type Service } from '~/data/tjenester'

const scenario = useScenario()

const services = ref<Service[]>(await getServices(scenario))

const switches = new Map<string, InstanceType<typeof VdSwitch>>()
function setSwitchRef(id: string, el: unknown) {
  if (el) switches.set(id, el as InstanceType<typeof VdSwitch>)
  else switches.delete(id)
}

const successMessage = ref('')
const errorMessage = ref('')

const pending = ref<Service | null>(null)
const dialogOpen = ref(false)
let confirmed = false

function priceText(service: Service): string {
  return service.pricePerMonth === 0 ? 'Inkludert' : `${service.pricePerMonth} kr/md.`
}

function clearMessages() {
  successMessage.value = ''
  errorMessage.value = ''
}

async function save(service: Service, on: boolean) {
  clearMessages()
  // Let the closed alerts reach the page before the new message, so it is read out again.
  await nextTick()
  const result = await setService(service.id, on, scenario)
  if (result.ok) {
    service.on = on
    successMessage.value = `${service.name} ${on ? 'er slått på.' : 'er slått av.'}`
  } else {
    errorMessage.value = result.message
  }
}

function onSwitchClick(service: Service, event: MouseEvent) {
  // The switch shows only what is saved: it changes once setService has answered.
  event.preventDefault()
  const on = !service.on
  if (on && service.pricePerMonth > 0) {
    clearMessages()
    confirmed = false
    pending.value = service
    dialogOpen.value = true
    return
  }
  void save(service, on)
}

function cancel() {
  dialogOpen.value = false
}

function confirm() {
  const service = pending.value
  confirmed = true
  dialogOpen.value = false
  if (service) void save(service, true)
}

async function onDialogClose() {
  const service = pending.value
  if (!confirmed && service) {
    await nextTick()
    switches.get(service.id)?.focus()
  }
}
</script>

<template>
  <div class="tjenester">
    <VdStack gap="l">
      <VdHeading :level="1">
        Tilleggstjenester
      </VdHeading>

      <VdAlert
        tone="success"
        announce="polite"
        :open="successMessage !== ''"
      >
        {{ successMessage }}
      </VdAlert>
      <VdAlert
        tone="danger"
        announce="assertive"
        :open="errorMessage !== ''"
      >
        {{ errorMessage }}
      </VdAlert>

      <VdStack
        as="ul"
        gap="m"
        class="tjenester__list"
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
    </VdStack>

    <VdDialog
      v-model:open="dialogOpen"
      :title="pending ? `Slå på ${pending.name}?` : ''"
      size="s"
      @close="onDialogClose"
    >
      <VdStack
        v-if="pending"
        gap="s"
      >
        <VdText>{{ pending.name }} koster {{ pending.pricePerMonth }} kr/md.</VdText>
        <VdText>Beløpet kommer på fakturaen fra og med neste måned.</VdText>
      </VdStack>
      <template #actions>
        <VdButton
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
  </div>
</template>

<style scoped>
.tjenester {
  max-inline-size: var(--vd-size-content-max);
  padding: var(--vd-space-m);
}

.tjenester__list {
  list-style: none;
  padding: 0;
}
</style>
