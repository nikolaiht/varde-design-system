<script setup lang="ts">
import { VdAlert, VdButton, VdDialog, VdHeading, VdStack, VdSwitch, VdText } from '@varde/vue'
import { computed, nextTick, ref } from 'vue'
import { getServices, setService, type Service } from '~/data/tjenester'

const scenario = useScenario()

const services = ref<Service[]>(await getServices(scenario))

const switches = new Map<string, InstanceType<typeof VdSwitch>>()
function setSwitchRef(id: string, el: unknown): void {
  if (el) switches.set(id, el as InstanceType<typeof VdSwitch>)
  else switches.delete(id)
}

function priceText(service: Service): string {
  return service.pricePerMonth === 0 ? 'Inkludert' : `${service.pricePerMonth} kr/md.`
}

// Only the message about the latest change is shown. Both alerts stay rendered, so that
// opening one is announced.
const successMessage = ref('')
const errorMessage = ref('')

async function clearMessages(): Promise<void> {
  successMessage.value = ''
  errorMessage.value = ''
  await nextTick()
}

async function save(service: Service, on: boolean): Promise<void> {
  await clearMessages()
  const before = service.on
  service.on = on
  const result = await setService(service.id, on, scenario)
  if (result.ok) {
    successMessage.value = `${service.name} er ${on ? 'slått på' : 'slått av'}.`
  }
  else {
    service.on = before
    errorMessage.value = result.message
  }
}

// Confirmation before a service that costs money is turned on.
const pending = ref<Service | null>(null)
const dialogOpen = ref(false)

const dialogTitle = computed(() => (pending.value ? `Slå på ${pending.value.name}?` : ''))

function onSwitchClick(service: Service, event: MouseEvent): void {
  if (service.pricePerMonth > 0 && !service.on) {
    event.preventDefault()
    pending.value = service
    dialogOpen.value = true
  }
}

function cancel(): void {
  dialogOpen.value = false
}

function confirm(): void {
  dialogOpen.value = false
  if (pending.value) void save(pending.value, true)
}

async function onDialogClose(): Promise<void> {
  const service = pending.value
  if (!service) return
  await nextTick()
  // Focus goes back to the switch the question came from, whatever the answer.
  switches.get(service.id)?.focus()
  pending.value = null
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
      class="services"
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
          @update:model-value="save(service, $event)"
        />
      </li>
    </VdStack>

    <VdDialog
      v-model:open="dialogOpen"
      :title="dialogTitle"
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
  </VdStack>
</template>

<style scoped>
.services {
  list-style: none;
  padding: 0;
}
</style>
