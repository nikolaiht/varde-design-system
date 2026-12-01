<script setup lang="ts">
import { VdAlert, VdButton, VdCard, VdHeading, VdStack, VdText } from '@varde/vue'
import { nextTick, ref } from 'vue'
import { getStatus, type Fault } from '~/data/driftsmelding'

useHead({ title: 'Driftsmeldinger' })

const scenario = useScenario()

// Which reading of the status this is: 1 when the screen opens, then one more for each check.
const attempt = ref(1)
const { data: status } = await useAsyncData('driftsmelding-status', () => getStatus(scenario, 1))
const fault = ref<Fault | null>(status.value?.fault ?? null)

type Result = 'still-faulty' | 'fixed' | 'still-ok'
const MESSAGES: Record<Result, { tone: 'warning' | 'success'; text: string }> = {
  'still-faulty': { tone: 'warning', text: 'Feilen er ikke rettet ennå.' },
  'fixed': { tone: 'success', text: 'Mobilnettet fungerer igjen.' },
  'still-ok': { tone: 'success', text: 'Alt fungerer fortsatt som det skal.' },
}

const result = ref<Result | null>(null)
const resultOpen = ref(false)
const checking = ref(false)

async function checkAgain(): Promise<void> {
  checking.value = true
  // Close the message first, so the next one is read out even when it is the same as the last.
  resultOpen.value = false
  try {
    const hadFault = fault.value !== null
    attempt.value += 1
    const next = await getStatus(scenario, attempt.value)
    fault.value = next.fault
    result.value = next.fault ? 'still-faulty' : hadFault ? 'fixed' : 'still-ok'
    await nextTick()
    resultOpen.value = true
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
        v-if="fault"
        as="section"
        :heading="fault.title"
        :heading-level="2"
      >
        <VdStack gap="xs">
          <VdText>Berørte tjenester: {{ fault.affected }}</VdText>
          <VdText>Feilen startet: {{ fault.since }}</VdText>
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
        :tone="result ? MESSAGES[result].tone : 'info'"
        announce="polite"
        :open="resultOpen && result !== null"
      >
        {{ result ? MESSAGES[result].text : '' }}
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
  </div>
</template>

<style scoped>
.driftsmelding {
  max-inline-size: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-l) var(--vd-space-m);
}
</style>
