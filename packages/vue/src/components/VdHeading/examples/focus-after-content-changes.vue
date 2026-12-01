<script setup lang="ts">
import { VdButton, VdHeading, VdStack, VdText } from '@varde/vue'
import { nextTick, ref, useTemplateRef } from 'vue'

const requested = ref(false)
const receipt = useTemplateRef<InstanceType<typeof VdHeading>>('receipt')

async function request(): Promise<void> {
  requested.value = true
  // The button that had focus is gone with the content it was in. The heading of what replaced
  // it is in the page after the next tick, and then it takes the focus.
  await nextTick()
  receipt.value?.focus()
}
</script>

<template>
  <VdStack
    v-if="!requested"
    gap="m"
    align="start"
  >
    <VdHeading :level="2">
      Be om å bli oppringt
    </VdHeading>
    <VdText>Vi ringer deg på nummeret du er logget inn med.</VdText>
    <VdButton
      variant="primary"
      @click="request"
    >
      Ring meg opp
    </VdButton>
  </VdStack>
  <VdStack
    v-else
    gap="m"
  >
    <VdHeading
      ref="receipt"
      :level="2"
    >
      Vi ringer deg før kl. 16
    </VdHeading>
    <VdText>Har du ikke hørt fra oss innen da, kan du be om en ny oppringning.</VdText>
  </VdStack>
</template>
