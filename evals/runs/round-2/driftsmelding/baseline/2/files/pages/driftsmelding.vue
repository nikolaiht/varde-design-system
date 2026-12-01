<script setup lang="ts">
import { getStatus, type Fault } from '~/data/driftsmelding'

type Result = 'still-faulty' | 'fixed' | 'still-ok'

const MESSAGES: Record<Result, { text: string, tone: 'warning' | 'success' }> = {
  'still-faulty': { text: 'Feilen er ikke rettet ennå.', tone: 'warning' },
  'fixed': { text: 'Mobilnettet fungerer igjen.', tone: 'success' },
  'still-ok': { text: 'Alt fungerer fortsatt som det skal.', tone: 'success' },
}

useHead({ title: 'Driftsmeldinger' })

const scenario = useScenario()

// The first reading is attempt 1. It is done on the server and handed over to the browser.
const { data: initial } = await useAsyncData(
  `driftsmelding-${scenario}`,
  () => getStatus(scenario, 1),
)

const fault = ref<Fault | null>(initial.value?.fault ?? null)
const attempt = ref(1)
const checking = ref(false)

const result = ref<Result | null>(null)
const messageOpen = ref(false)
const message = computed(() => (result.value ? MESSAGES[result.value] : null))

async function checkAgain() {
  if (checking.value) return
  checking.value = true

  const hadFault = fault.value !== null
  // Close the live region first, so that the same message is read out again on a new check.
  messageOpen.value = false

  try {
    await nextTick()
    attempt.value += 1
    const status = await getStatus(scenario, attempt.value)
    fault.value = status.fault

    if (status.fault) result.value = 'still-faulty'
    else result.value = hadFault ? 'fixed' : 'still-ok'

    await nextTick()
    messageOpen.value = true
  }
  finally {
    checking.value = false
  }
}
</script>

<template>
  <VdStack
    class="driftsmelding"
    gap="l"
  >
    <VdHeading :level="1">
      Driftsmeldinger
    </VdHeading>

    <DriftsmeldingFaultCard
      v-if="fault"
      :fault="fault"
    />
    <DriftsmeldingNoFault v-else />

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
        variant="primary"
        :loading="checking"
        loading-label="Sjekker"
        @click="checkAgain"
      >
        Sjekk på nytt
      </VdButton>
      <VdButton
        variant="ghost"
        href="/hjelp"
      >
        Få hjelp
      </VdButton>
    </VdStack>
  </VdStack>
</template>

<style scoped>
.driftsmelding {
  max-inline-size: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-l) var(--vd-space-m);
}
</style>
