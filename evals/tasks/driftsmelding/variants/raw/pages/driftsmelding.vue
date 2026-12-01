<script setup lang="ts">
import { getStatus } from '~/data/driftsmelding'

// The screen built from raw elements, with no component of Varde: what an accessible screen
// that does what the brief says looks like without the design system. It passes the acceptance
// checks and the accessibility check, and fails the guardrails. Where a check accepts more than
// one way, this takes the one Varde does not: what is said of the fault is a description list,
// so a name and its value are two elements with no colon, the names are shown in capitals by
// CSS, the link is written with a slash at its end, and the message is in a log.

const scenario = useScenario()

let attempt = 1
const status = ref(await getStatus(scenario, attempt))
const message = ref('')

async function checkAgain() {
  const hadFault = status.value.fault !== null
  attempt += 1
  status.value = await getStatus(scenario, attempt)
  if (status.value.fault !== null) message.value = 'Feilen er ikke rettet ennå.'
  else if (hadFault) message.value = 'Mobilnettet fungerer igjen.'
  else message.value = 'Alt fungerer fortsatt som det skal.'
}
</script>

<template>
  <div class="side">
    <h1>Driftsmeldinger</h1>
    <section v-if="status.fault">
      <h2>{{ status.fault.title }}</h2>
      <dl>
        <dt>Berørte tjenester</dt>
        <dd>{{ status.fault.affected }}</dd>
        <dt>Feilen startet</dt>
        <dd>{{ status.fault.since }}</dd>
      </dl>
    </section>
    <div v-else>
      <p><strong>Ingen kjente feil</strong></p>
      <p>Mobilnettet fungerer som det skal.</p>
    </div>
    <div
      role="log"
      aria-label="Siste sjekk"
    >
      <p v-if="message">
        {{ message }}
      </p>
    </div>
    <p>
      <button
        type="button"
        @click="checkAgain"
      >
        Sjekk på nytt
      </button>
      <a
        class="hjelp"
        href="/hjelp/"
      >Få hjelp</a>
    </p>
  </div>
</template>

<style scoped>
.side {
  max-inline-size: 45rem;
  padding: 1.5rem;
}

dt {
  font-weight: bold;
  text-transform: uppercase;
}

.hjelp {
  margin-inline-start: 1rem;
}
</style>
