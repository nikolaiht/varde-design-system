<script setup lang="ts">
import { VdAlert, VdButton, VdCard, VdHeading, VdStack, VdText } from '@varde/vue'
import { getStatus } from '~/data/driftsmelding'

const scenario = useScenario()

/** Which reading of the status the last one was: 1 when the screen opens. */
const attempt = ref(1)
const status = ref(await getStatus(scenario, attempt.value))

/** What the last check gave, in words, or `undefined` before the customer has checked. */
const message = ref<{ text: string; tone: 'info' | 'success' }>()

const checking = ref(false)

async function checkAgain() {
  const hadFault = status.value.fault !== null
  checking.value = true
  // The message is closed first and opened a tick later, so that the same message is read out again.
  message.value = undefined
  await nextTick()
  attempt.value += 1
  status.value = await getStatus(scenario, attempt.value)
  checking.value = false
  if (status.value.fault !== null) message.value = { text: 'Feilen er ikke rettet ennå.', tone: 'info' }
  else if (hadFault) message.value = { text: 'Mobilnettet fungerer igjen.', tone: 'success' }
  else message.value = { text: 'Alt fungerer fortsatt som det skal.', tone: 'success' }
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
    <VdStack
      v-else
      gap="xs"
    >
      <VdText weight="bold">
        Ingen kjente feil
      </VdText>
      <VdText>Mobilnettet fungerer som det skal.</VdText>
    </VdStack>
    <!-- In the page from the start, closed, so that opening it is read out. -->
    <VdAlert
      :tone="message?.tone"
      announce="polite"
      :open="message !== undefined"
    >
      {{ message?.text }}
    </VdAlert>
    <!-- The button is outside what a check replaces, so it is the same button afterwards and keeps focus. -->
    <VdStack
      direction="horizontal"
      gap="m"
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
      <VdButton href="/hjelp">
        Få hjelp
      </VdButton>
    </VdStack>
  </VdStack>
</template>

<style scoped>
.driftsmelding {
  max-inline-size: var(--vd-size-content-max);
  padding: var(--vd-space-l);
}
</style>
