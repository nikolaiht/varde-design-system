<script setup lang="ts">
import { getStatus } from '~/data/driftsmelding'
import type { Status } from '~/data/driftsmelding'

type Outcome = 'still-faulty' | 'fixed' | 'still-ok'

const MESSAGES: Record<Outcome, { tone: 'warning' | 'success', text: string }> = {
  'still-faulty': { tone: 'warning', text: 'Feilen er ikke rettet ennå.' },
  'fixed': { tone: 'success', text: 'Mobilnettet fungerer igjen.' },
  'still-ok': { tone: 'success', text: 'Alt fungerer fortsatt som det skal.' },
}

useHead({ title: 'Driftsmeldinger – Varde Min side' })

const scenario = useScenario()

/** Which reading of the status the screen last made: 1 when it opens. */
const attempt = ref(1)

const { data } = await useAsyncData(
  `driftsmelding-${scenario}`,
  () => getStatus(scenario, 1),
)

const status = ref<Status>(data.value ?? { fault: null })
const checking = ref(false)
const outcome = ref<Outcome | null>(null)
const messageOpen = ref(false)
const message = computed(() => (outcome.value ? MESSAGES[outcome.value] : null))

const checkButton = useTemplateRef('checkButton')

async function checkAgain() {
  if (checking.value) return
  checking.value = true
  // Close the message first, so that the same message is read out again when it comes back.
  messageOpen.value = false
  const hadFault = status.value.fault !== null
  try {
    attempt.value += 1
    const next = await getStatus(scenario, attempt.value)
    status.value = next
    if (next.fault) outcome.value = 'still-faulty'
    else outcome.value = hadFault ? 'fixed' : 'still-ok'
    await nextTick()
    messageOpen.value = true
  }
  finally {
    checking.value = false
    // The content around the button may have been replaced; keep the customer on the button.
    if (import.meta.client && (document.activeElement === document.body || document.activeElement === null)) {
      checkButton.value?.focus()
    }
  }
}
</script>

<template>
  <div class="driftsmelding">
    <VdStack gap="l">
      <VdHeading :level="1">
        Driftsmeldinger
      </VdHeading>

      <DriftsmeldingStatusCard :fault="status.fault" />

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

      <VdAlert
        announce="polite"
        :open="messageOpen && message !== null"
        :tone="message?.tone ?? 'info'"
      >
        {{ message?.text }}
      </VdAlert>
    </VdStack>
  </div>
</template>

<style scoped>
.driftsmelding {
  max-inline-size: 65ch;
  margin-inline: auto;
  padding: var(--vd-space-l) var(--vd-space-m);
}
</style>
