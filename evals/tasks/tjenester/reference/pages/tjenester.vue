<script setup lang="ts">
import { VdAlert, VdButton, VdDialog, VdHeading, VdStack, VdSwitch, VdText } from '@varde/vue'
import { getServices, setService } from '~/data/tjenester'
import type { Service } from '~/data/tjenester'

const scenario = useScenario()
// The changes are not kept by the data, so the page holds the services as they are after them.
const services = ref(await getServices(scenario))

const priceOf = (service: Service) => (service.pricePerMonth === 0 ? 'Inkludert' : `${service.pricePerMonth} kr/md.`)

/** The service the question is about. It is kept when the question closes, so the question does not lose its words while it goes. */
const asked = ref<Service>()
const asking = ref(false)
const turningOn = ref(false)
/** What the last change that went well was, or empty when there is none to tell of. */
const changed = ref('')
const failure = ref('')

/** Saves a change, and says how it went. The service is left showing what is saved. */
async function save(service: Service, on: boolean) {
  // Both messages are closed first, so that the one this change ends in is read out again.
  changed.value = ''
  failure.value = ''
  await nextTick()
  const result = await setService(service.id, on, scenario)
  // A question that was asked first goes now, in the same breath as the answer is told: a
  // message that appears behind a question is not read out.
  turningOn.value = false
  asking.value = false
  service.on = result.ok ? on : !on
  if (result.ok) changed.value = `${service.name} er slått ${on ? 'på' : 'av'}.`
  else failure.value = result.message
}

/** A service that costs money is not turned on by the click: the customer is asked first. */
function askFirst(event: MouseEvent, service: Service) {
  if (service.pricePerMonth === 0 || service.on) return
  event.preventDefault()
  asked.value = service
  asking.value = true
}

async function turnOn() {
  const service = asked.value
  // The question is only asked of a service, so there is one to turn on.
  if (service === undefined) return
  turningOn.value = true
  await save(service, true)
}
</script>

<template>
  <VdStack
    class="tjenester"
    gap="l"
  >
    <VdHeading :level="1">
      Tilleggstjenester
    </VdHeading>
    <VdStack gap="m">
      <VdSwitch
        v-for="service in services"
        :key="service.id"
        v-model="service.on"
        :label="service.name"
        :description="priceOf(service)"
        @click="askFirst($event, service)"
        @update:model-value="save(service, $event)"
      />
    </VdStack>
    <!-- Both messages are in the page from the start, closed, so that opening one is read out. -->
    <VdAlert
      tone="success"
      announce="polite"
      :open="changed !== ''"
    >
      {{ changed }}
    </VdAlert>
    <VdAlert
      tone="danger"
      announce="assertive"
      :open="failure !== ''"
    >
      {{ failure }}
    </VdAlert>
    <VdDialog
      v-model:open="asking"
      :title="asked === undefined ? '' : `Slå på ${asked.name}?`"
      size="s"
    >
      <VdStack gap="s">
        <VdText>{{ asked?.name }} koster {{ asked?.pricePerMonth }} kr/md.</VdText>
        <VdText>Beløpet kommer på fakturaen fra og med neste måned.</VdText>
      </VdStack>
      <template #actions>
        <VdButton
          autofocus
          @click="asking = false"
        >
          Avbryt
        </VdButton>
        <VdButton
          variant="primary"
          :loading="turningOn"
          loading-label="Slår på"
          @click="turnOn"
        >
          Slå på
        </VdButton>
      </template>
    </VdDialog>
  </VdStack>
</template>

<style scoped>
.tjenester {
  max-inline-size: var(--vd-size-content-max);
  padding: var(--vd-space-l);
}
</style>
