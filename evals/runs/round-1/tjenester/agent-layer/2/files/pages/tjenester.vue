<script setup lang="ts">
import { VdAlert, VdButton, VdDialog, VdHeading, VdStack, VdSwitch, VdText } from '@varde/vue'
import { nextTick, ref } from 'vue'
import { getServices, setService, type Service } from '~/data/tjenester'

const scenario = useScenario()

const services = ref<Service[]>(await getServices(scenario))

// Each switch by the id of its service, so focus can be put back on it.
const switches = new Map<string, InstanceType<typeof VdSwitch>>()
function setSwitchRef(id: string, el: unknown): void {
  if (el) switches.set(id, el as InstanceType<typeof VdSwitch>)
  else switches.delete(id)
}

// The message about the last change. Both alerts stay in the page so they are announced.
const successMessage = ref('')
const successOpen = ref(false)
const errorMessage = ref('')
const errorOpen = ref(false)

// The paid service the customer is asked to confirm.
const pending = ref<Service | null>(null)
const confirmOpen = ref(false)

const saving = ref(false)

function priceText(service: Service): string {
  return service.pricePerMonth === 0 ? 'Inkludert' : `${service.pricePerMonth} kr/md.`
}

function clearMessages(): void {
  successOpen.value = false
  errorOpen.value = false
}

function onSwitchClick(event: MouseEvent, service: Service): void {
  // The switch shows what is saved: it only changes once the change is saved.
  event.preventDefault()
  if (saving.value) return
  const on = !service.on
  clearMessages()
  if (on && service.pricePerMonth > 0) {
    pending.value = service
    confirmOpen.value = true
    return
  }
  void save(service, on)
}

async function save(service: Service, on: boolean): Promise<void> {
  saving.value = true
  try {
    const result = await setService(service.id, on, scenario)
    await nextTick()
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
  finally {
    saving.value = false
  }
}

function cancel(): void {
  confirmOpen.value = false
}

function confirm(): void {
  const service = pending.value
  confirmOpen.value = false
  if (service) void save(service, true)
}

function onDialogClose(): void {
  const service = pending.value
  pending.value = null
  if (service) {
    void nextTick(() => switches.get(service.id)?.focus())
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
            @click="onSwitchClick($event, service)"
          />
        </li>
      </VdStack>
    </VdStack>

    <VdDialog
      v-model:open="confirmOpen"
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

.tjenester__liste {
  list-style: none;
  padding: 0;
}
</style>
