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

// Only the message about the last change is shown. Both alerts stay in the page so they are announced.
const successMessage = ref('')
const successOpen = ref(false)
const errorMessage = ref('')
const errorOpen = ref(false)

function clearMessages(): void {
  successOpen.value = false
  errorOpen.value = false
}

const saving = ref(false)

async function save(service: Service, on: boolean): Promise<void> {
  clearMessages()
  saving.value = true
  // Let the closed alerts reach the page, so a new message is announced even if the text is the same.
  await nextTick()
  const result = await setService(service.id, on, scenario)
  saving.value = false
  if (result.ok) {
    service.on = on
    successMessage.value = `${service.name} er slått ${on ? 'på' : 'av'}.`
    successOpen.value = true
  }
  else {
    errorMessage.value = result.message
    errorOpen.value = true
  }
}

// Confirmation before a service that costs money is turned on.
const pending = ref<Service | null>(null)
const dialogOpen = ref(false)
let confirmed = false

const dialogTitle = computed(() => (pending.value ? `Slå på ${pending.value.name}?` : ''))

function onSwitchClick(service: Service, event: MouseEvent): void {
  // The switch shows only what has been saved: the model is set when the save goes well.
  event.preventDefault()
  if (saving.value) return
  const on = !service.on
  if (on && service.pricePerMonth > 0) {
    clearMessages()
    pending.value = service
    confirmed = false
    dialogOpen.value = true
    return
  }
  void save(service, on)
}

function cancel(): void {
  dialogOpen.value = false
}

function confirm(): void {
  confirmed = true
  dialogOpen.value = false
  if (pending.value) void save(pending.value, true)
}

async function onDialogClose(): Promise<void> {
  const service = pending.value
  if (!confirmed && service) {
    await nextTick()
    switches.get(service.id)?.focus()
  }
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
      :open="successOpen"
    >
      {{ successMessage }}
    </VdAlert>
    <VdAlert
      tone="danger"
      announce="assertive"
      :open="errorOpen"
    >
      {{ errorMessage }}
    </VdAlert>

    <VdStack
      as="ul"
      gap="m"
      class="tjenester"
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
.tjenester {
  margin: 0;
  padding: 0;
  list-style: none;
}
</style>
