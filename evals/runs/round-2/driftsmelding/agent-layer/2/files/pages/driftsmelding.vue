<script setup lang="ts">
import { VdAlert, VdButton, VdHeading, VdStack } from '@varde/vue'
import { nextTick, ref } from 'vue'
import FaultStatus from '~/components/driftsmelding/FaultStatus.vue'
import { getStatus, type Fault } from '~/data/driftsmelding'

useHead({ title: 'Driftsmeldinger' })

const scenario = useScenario()

// The screen counts its own readings: 1 when it opens, 2 the first time the customer checks again.
const attempt = ref(1)
const { data: initial } = await useAsyncData(`driftsmelding-${scenario}`, () => getStatus(scenario, 1))
const fault = ref<Fault | null>(initial.value?.fault ?? null)

type Result = 'still-faulty' | 'fixed' | 'still-ok'
const MESSAGES: Record<Result, string> = {
  'still-faulty': 'Feilen er ikke rettet ennå.',
  'fixed': 'Mobilnettet fungerer igjen.',
  'still-ok': 'Alt fungerer fortsatt som det skal.',
}

const result = ref<Result | null>(null)
const showResult = ref(false)
const checking = ref(false)

async function checkAgain(): Promise<void> {
  // The button stays as it is while checking, so it keeps keyboard focus. A second click waits.
  if (checking.value) return
  checking.value = true
  // Close the message first, so the next one is read out even when it is the same as the last.
  showResult.value = false
  try {
    const hadFault = fault.value !== null
    attempt.value += 1
    const status = await getStatus(scenario, attempt.value)
    fault.value = status.fault
    if (status.fault) result.value = 'still-faulty'
    else result.value = hadFault ? 'fixed' : 'still-ok'
    await nextTick()
    showResult.value = true
  }
  finally {
    checking.value = false
  }
}
</script>

<template>
  <div class="driftsmelding">
    <VdStack gap="l">
      <VdHeading :level="1">
        Driftsmeldinger
      </VdHeading>

      <FaultStatus :fault="fault" />

      <VdAlert
        :tone="result === 'still-faulty' ? 'info' : 'success'"
        announce="polite"
        :open="showResult"
      >
        {{ result ? MESSAGES[result] : '' }}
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
