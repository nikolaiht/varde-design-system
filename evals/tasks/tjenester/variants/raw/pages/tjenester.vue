<script setup lang="ts">
import { getServices, setService } from '~/data/tjenester'
import type { Service } from '~/data/tjenester'

// The screen built from raw elements, with no component of Varde: what an accessible screen
// that does what the brief says looks like without the design system. It passes the acceptance
// checks and the accessibility check, and fails the guardrails. Where a check accepts more than
// one way, this takes the one Varde does not: a service is a button that says whether it is
// pressed, the question is the browser's own dialog, and one live region holds both messages.

const scenario = useScenario()
const services = ref(await getServices(scenario))

const priceOf = (service: Service) => (service.pricePerMonth === 0 ? 'Inkludert' : `${service.pricePerMonth} kr/md.`)

const asked = ref<Service>()
const message = ref('')
const question = useTemplateRef<HTMLDialogElement>('question')

async function save(service: Service, on: boolean) {
  message.value = ''
  const result = await setService(service.id, on, scenario)
  if (result.ok) service.on = on
  message.value = result.ok ? `${service.name} er slått ${on ? 'på' : 'av'}.` : result.message
}

/** A service that costs money is not turned on at once: the customer is asked first. */
function change(service: Service) {
  if (service.pricePerMonth > 0 && !service.on) {
    asked.value = service
    question.value?.showModal()
    return
  }
  void save(service, !service.on)
}

async function turnOn() {
  const service = asked.value
  question.value?.close()
  if (service !== undefined) await save(service, true)
}
</script>

<template>
  <div class="side">
    <h1>Tilleggstjenester</h1>
    <ul>
      <li
        v-for="service in services"
        :key="service.id"
      >
        <button
          type="button"
          :aria-pressed="service.on"
          :aria-describedby="`${service.id}-pris`"
          @click="change(service)"
        >
          {{ service.name }}
        </button>
        <span>{{ service.on ? 'På' : 'Av' }}</span>
        <span :id="`${service.id}-pris`">{{ priceOf(service) }}</span>
      </li>
    </ul>
    <p aria-live="polite">
      {{ message }}
    </p>
    <dialog
      ref="question"
      aria-labelledby="sporsmal-tittel"
    >
      <h2 id="sporsmal-tittel">
        Slå på {{ asked?.name }}?
      </h2>
      <p>{{ asked?.name }} koster {{ asked?.pricePerMonth }} kr/md. Beløpet kommer på fakturaen fra og med neste måned.</p>
      <button
        type="button"
        autofocus
        @click="question?.close()"
      >
        Avbryt
      </button>
      <button
        type="button"
        @click="turnOn"
      >
        Slå på
      </button>
    </dialog>
  </div>
</template>

<style scoped>
.side {
  max-inline-size: 45rem;
  padding: 1.5rem;
}

ul {
  padding: 0;
  list-style: none;
}

li {
  display: flex;
  gap: 1rem;
  align-items: center;
  margin-block: 0.5rem;
}

button[aria-pressed='true'] {
  font-weight: bold;
}

dialog button + button {
  margin-inline-start: 0.5rem;
}
</style>
