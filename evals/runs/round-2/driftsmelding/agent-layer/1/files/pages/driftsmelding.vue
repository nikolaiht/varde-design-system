<script setup lang="ts">
import { VdAlert, VdButton, VdCard, VdHeading, VdStack, VdText } from '@varde/vue'
import { nextTick, ref } from 'vue'
import { getStatus, type Fault } from '~/data/driftsmelding'

type Result = 'still-faulty' | 'fixed' | 'still-ok'

const MESSAGES: Record<Result, { tone: 'warning' | 'success', text: string }> = {
  'still-faulty': { tone: 'warning', text: 'Feilen er ikke rettet ennå.' },
  'fixed': { tone: 'success', text: 'Mobilnettet fungerer igjen.' },
  'still-ok': { tone: 'success', text: 'Alt fungerer fortsatt som det skal.' },
}

const scenario = useScenario()

const { data: initial } = await useAsyncData(`driftsmelding-${scenario}`, () => getStatus(scenario, 1))

const fault = ref<Fault | null>(initial.value?.fault ?? null)
const attempt = ref(1)
const checking = ref(false)
const result = ref<Result | null>(null)
const resultOpen = ref(false)

async function checkAgain(): Promise<void> {
  if (checking.value) return
  checking.value = true
  try {
    const hadFault = fault.value !== null
    attempt.value += 1
    const status = await getStatus(scenario, attempt.value)
    fault.value = status.fault

    // Close the message first, so that the same message is read out again when it is reopened.
    resultOpen.value = false
    await nextTick()
    if (status.fault) result.value = 'still-faulty'
    else result.value = hadFault ? 'fixed' : 'still-ok'
    resultOpen.value = true
  }
  finally {
    checking.value = false
  }
}

useHead({ title: 'Driftsmeldinger' })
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

      <VdStack gap="m">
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
          <VdButton
            variant="ghost"
            href="/hjelp"
          >
            Få hjelp
          </VdButton>
        </VdStack>
        <VdAlert
          :tone="result ? MESSAGES[result].tone : 'info'"
          announce="polite"
          :open="resultOpen"
        >
          {{ result ? MESSAGES[result].text : '' }}
        </VdAlert>
      </VdStack>
    </VdStack>
  </div>
</template>

<style scoped>
.driftsmelding {
  max-inline-size: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-xl) var(--vd-space-m);
}
</style>
