<script setup lang="ts">
import { getStatus, type Fault } from '~/data/driftsmelding'

type Outcome = 'still-faulty' | 'fixed' | 'still-ok'

const MESSAGES: Record<Outcome, { text: string, tone: 'warning' | 'success' | 'info' }> = {
  'still-faulty': { text: 'Feilen er ikke rettet ennå.', tone: 'warning' },
  'fixed': { text: 'Mobilnettet fungerer igjen.', tone: 'success' },
  'still-ok': { text: 'Alt fungerer fortsatt som det skal.', tone: 'info' },
}

useHead({ title: 'Driftsmeldinger – Varde Min side' })

const scenario = useScenario()

// The first reading is attempt 1, made when the screen opens (on the server, then reused in the browser).
const { data } = await useAsyncData(`driftsmelding-status-${scenario}`, () => getStatus(scenario, 1))

const fault = ref<Fault | null>(data.value?.fault ?? null)
const attempt = ref(1)
const checking = ref(false)

const outcome = ref<Outcome | null>(null)
const messageOpen = ref(false)
const message = computed(() => (outcome.value ? MESSAGES[outcome.value] : null))

const checkButton = ref<{ focus: () => void } | null>(null)

function wait(ms: number) {
  return new Promise<void>(resolve => setTimeout(resolve, ms))
}

async function checkAgain() {
  if (checking.value) return
  checking.value = true
  // Empty the live region first, so that the same message is read out again on a new check.
  messageOpen.value = false
  const hadFault = fault.value !== null
  try {
    attempt.value += 1
    const status = await getStatus(scenario, attempt.value)
    fault.value = status.fault
    if (status.fault) outcome.value = 'still-faulty'
    else outcome.value = hadFault ? 'fixed' : 'still-ok'
    await nextTick()
    await wait(100)
    messageOpen.value = true
  }
  finally {
    checking.value = false
    // The content below the heading may have been replaced; keep the customer on the button.
    await nextTick()
    checkButton.value?.focus()
  }
}
</script>

<template>
  <div class="driftsmelding">
    <VdStack gap="l">
      <VdHeading :level="1">
        Driftsmeldinger
      </VdHeading>

      <DriftsmeldingStatusSummary :fault="fault" />

      <VdAlert
        announce="polite"
        :open="messageOpen && message !== null"
        :tone="message?.tone ?? 'info'"
      >
        {{ message?.text }}
      </VdAlert>

      <VdStack
        direction="horizontal"
        gap="m"
        align="center"
        wrap
      >
        <VdButton
          ref="checkButton"
          variant="primary"
          :loading="checking"
          loading-label="Sjekker status"
          @click="checkAgain"
        >
          Sjekk på nytt
        </VdButton>
        <VdButton
          href="/hjelp"
          variant="ghost"
        >
          Få hjelp
        </VdButton>
      </VdStack>
    </VdStack>
  </div>
</template>

<style scoped>
.driftsmelding {
  max-width: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-xl) var(--vd-space-m) var(--vd-space-3xl);
}
</style>
