<script setup lang="ts">
import { getStatus, type Fault } from '~/data/driftsmelding'

useHead({ title: 'Driftsmeldinger – Varde Min side' })

const scenario = useScenario()

// Første lesing (attempt 1) gjøres når skjermen åpnes, også når siden gjengis på serveren.
const { data: initial } = await useAsyncData(
  `driftsmelding-${scenario}`,
  () => getStatus(scenario, 1),
)

const fault = ref<Fault | null>(initial.value?.fault ?? null)
const attempt = ref(1)
const checking = ref(false)

type Result = 'still-faulty' | 'fixed' | 'still-ok'

const MESSAGES: Record<Result, { text: string, tone: 'info' | 'success' }> = {
  'still-faulty': { text: 'Feilen er ikke rettet ennå.', tone: 'info' },
  'fixed': { text: 'Mobilnettet fungerer igjen.', tone: 'success' },
  'still-ok': { text: 'Alt fungerer fortsatt som det skal.', tone: 'success' },
}

const result = ref<Result | null>(null)
const messageOpen = ref(false)
const message = computed(() => (result.value ? MESSAGES[result.value] : null))

async function checkAgain() {
  if (checking.value) return
  checking.value = true
  // Skjul forrige beskjed først, slik at skjermleseren leser opp beskjeden på nytt
  // også når den er den samme som sist.
  messageOpen.value = false
  try {
    const hadFault = fault.value !== null
    attempt.value += 1
    const status = await getStatus(scenario, attempt.value)
    await new Promise(resolve => setTimeout(resolve, 100))

    fault.value = status.fault
    if (status.fault) result.value = 'still-faulty'
    else result.value = hadFault ? 'fixed' : 'still-ok'
    messageOpen.value = true
  }
  finally {
    checking.value = false
  }
}
</script>

<template>
  <VdStack gap="l">
    <VdHeading :level="1">
      Driftsmeldinger
    </VdHeading>

    <DriftsmeldingStatus :fault="fault" />

    <VdAlert
      announce="polite"
      :open="messageOpen"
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
