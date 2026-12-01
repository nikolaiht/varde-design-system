<script setup lang="ts">
import { VdAlert, VdButton, VdCard, VdHeading, VdStack, VdText } from '@varde/vue'
import { computed, nextTick, ref } from 'vue'
import { getStatus, type Status } from '~/data/driftsmelding'

type Outcome = 'still-faulty' | 'fixed' | 'still-ok'

const scenario = useScenario()

// The screen counts its own readings: 1 when it opens, 2 the first time the customer checks again.
const attempt = ref(1)
const { data } = await useAsyncData(`driftsmelding-${scenario}`, () => getStatus(scenario, 1))
const status = ref<Status>(data.value ?? { fault: null })

const checking = ref(false)
const outcome = ref<Outcome | null>(null)
const announced = ref(false)

const messages: Record<Outcome, string> = {
  'still-faulty': 'Feilen er ikke rettet ennå.',
  'fixed': 'Mobilnettet fungerer igjen.',
  'still-ok': 'Alt fungerer fortsatt som det skal.',
}

const message = computed(() => (outcome.value ? messages[outcome.value] : ''))
const tone = computed(() => (outcome.value === 'still-faulty' ? 'info' : 'success'))

async function checkAgain(): Promise<void> {
  if (checking.value) return
  checking.value = true
  try {
    const hadFault = status.value.fault !== null
    attempt.value += 1
    const next = await getStatus(scenario, attempt.value)

    // Close the alert first, so the same message is read out again after a second check.
    announced.value = false
    await nextTick()

    status.value = next
    if (next.fault) outcome.value = 'still-faulty'
    else outcome.value = hadFault ? 'fixed' : 'still-ok'
    announced.value = true
  }
  finally {
    checking.value = false
  }
}
</script>

<template>
  <div class="driftsmelding">
    <VdStack gap="xl">
      <VdHeading :level="1">
        Driftsmeldinger
      </VdHeading>

      <VdCard
        v-if="status.fault"
        as="section"
        :heading="status.fault.title"
        :heading-level="2"
      >
        <VdStack gap="xs">
          <VdText>Berørte tjenester: {{ status.fault.affected }}</VdText>
          <VdText>Feilen startet: {{ status.fault.since }}</VdText>
        </VdStack>
      </VdCard>

      <VdCard v-else>
        <VdStack gap="xs">
          <VdText weight="bold">
            Ingen kjente feil
          </VdText>
          <VdText>Mobilnettet fungerer som det skal.</VdText>
        </VdStack>
      </VdCard>

      <VdAlert
        :tone="tone"
        announce="polite"
        :open="announced"
      >
        {{ message }}
      </VdAlert>

      <VdStack
        direction="horizontal"
        gap="m"
        wrap
      >
        <VdButton
          variant="primary"
          @click="checkAgain"
        >
          Sjekk på nytt
        </VdButton>
        <VdButton href="/hjelp">
          Få hjelp
        </VdButton>
      </VdStack>
    </VdStack>
  </div>
</template>

<style scoped>
.driftsmelding {
  max-inline-size: var(--vd-size-content-max);
  padding: var(--vd-space-m);
}
</style>
