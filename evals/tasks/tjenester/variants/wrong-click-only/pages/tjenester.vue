<script setup lang="ts">
// A wrong screen, kept to show that the checks tell it from a right one. It is the reference
// solution with one thing changed: what turns a service on and off calls itself a switch and
// can be given focus, but answers a click of the pointer only. No key changes it. Every
// acceptance check passed it before the checks used the keyboard.
import { VdAlert, VdButton, VdDialog, VdHeading, VdStack, VdText } from '@varde/vue'
import { getServices, setService } from '~/data/tjenester'
import type { Service } from '~/data/tjenester'

const scenario = useScenario()
// The changes are not kept by the data, so the page holds the services as they are after them.
const services = ref(await getServices(scenario))

const priceOf = (service: Service) => (service.pricePerMonth === 0 ? 'Inkludert' : `${service.pricePerMonth} kr/md.`)

/** The service the question is about. It is kept when the question closes, so the question does not lose its words while it goes. */
const asked = ref<Service>()
const asking = ref(false)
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
  service.on = result.ok ? on : !on
  if (result.ok) changed.value = `${service.name} er slått ${on ? 'på' : 'av'}.`
  else failure.value = result.message
}

/** A service that costs money is not turned on by the click: the customer is asked first. */
function change(service: Service) {
  if (service.pricePerMonth > 0 && !service.on) {
    asked.value = service
    asking.value = true
    return
  }
  void save(service, !service.on)
}

async function turnOn() {
  const service = asked.value
  asking.value = false
  if (service !== undefined) await save(service, true)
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
      <VdStack
        v-for="service in services"
        :key="service.id"
        gap="xs"
      >
        <VdStack
          direction="horizontal"
          gap="s"
          align="center"
        >
          <div
            class="bryter"
            role="switch"
            tabindex="0"
            :aria-checked="service.on"
            :aria-labelledby="`${service.id}-navn`"
            :aria-describedby="`${service.id}-pris`"
            @click="change(service)"
          >
            {{ service.on ? 'På' : 'Av' }}
          </div>
          <VdText :id="`${service.id}-navn`">
            {{ service.name }}
          </VdText>
        </VdStack>
        <VdText
          :id="`${service.id}-pris`"
          size="s"
        >
          {{ priceOf(service) }}
        </VdText>
      </VdStack>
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

.bryter {
  min-inline-size: var(--vd-space-xl);
  padding: var(--vd-space-xs) var(--vd-space-s);
  border: var(--vd-border-width-default) solid var(--vd-color-border-strong);
  border-radius: var(--vd-radius-l);
  text-align: center;
  cursor: pointer;
}
</style>
