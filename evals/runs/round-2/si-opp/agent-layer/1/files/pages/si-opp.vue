<script setup lang="ts">
import { VdAlert, VdButton, VdDialog, VdHeading, VdRadioGroup, VdStack, VdText } from '@varde/vue'
import { nextTick, ref, useTemplateRef, watch } from 'vue'
import { cancelSubscription, getCancellation, type Reason } from '~/data/si-opp'

const scenario = useScenario()
const cancellation = await getCancellation(scenario)

const reasons: { value: Reason; label: string }[] = [
  { value: 'price', label: 'Det er for dyrt' },
  { value: 'coverage', label: 'Dekningen er for dårlig' },
  { value: 'other-operator', label: 'Jeg bytter til en annen operatør' },
  { value: 'not-needed', label: 'Jeg trenger det ikke lenger' },
]

const reason = ref<Reason>()
const reasonError = ref<string>()
const confirmOpen = ref(false)
const saving = ref(false)
const saveError = ref<string>()
const cancelled = ref(false)

const reasonGroup = useTemplateRef<InstanceType<typeof VdRadioGroup>>('reasonGroup')
const continueButton = useTemplateRef<InstanceType<typeof VdButton>>('continueButton')
const receiptHeading = useTemplateRef<InstanceType<typeof VdHeading>>('receiptHeading')

let confirmed = false

watch(reason, (value) => {
  if (value !== undefined) reasonError.value = undefined
})

function onSubmit(): void {
  if (reason.value === undefined) {
    reasonError.value = 'Velg en grunn'
    reasonGroup.value?.focus()
    return
  }
  confirmed = false
  confirmOpen.value = true
}

async function onDialogClose(): Promise<void> {
  if (confirmed) return
  // The customer kept the subscription: nothing is cancelled, and focus goes back to the button.
  await nextTick()
  continueButton.value?.focus()
}

async function confirmCancel(): Promise<void> {
  const chosen = reason.value
  if (chosen === undefined) return
  confirmed = true
  confirmOpen.value = false
  saveError.value = undefined
  saving.value = true
  const result = await cancelSubscription(chosen, scenario)
  saving.value = false
  if (result.ok) {
    cancelled.value = true
    await nextTick()
    receiptHeading.value?.focus()
  }
  else {
    saveError.value = result.message
    await nextTick()
    continueButton.value?.focus()
  }
}
</script>

<template>
  <div class="si-opp">
    <VdStack gap="xl">
      <VdHeading :level="1">
        Si opp abonnement
      </VdHeading>

      <VdStack gap="2xs">
        <VdText weight="bold">
          {{ cancellation.subscription }}
        </VdText>
        <VdText tone="subtle">
          {{ cancellation.number }}
        </VdText>
      </VdStack>

      <VdAlert
        tone="warning"
        :title="`Du mister mobilnummeret ${cancellation.number}`"
      >
        Abonnementet avsluttes {{ cancellation.endDate }}. Etter det kan du ikke ringe, sende SMS eller bruke mobildata, og nummeret kan ikke hentes tilbake.
      </VdAlert>

      <VdAlert
        tone="danger"
        announce="assertive"
        :open="saveError !== undefined"
      >
        {{ saveError }}
      </VdAlert>

      <form
        v-if="!cancelled"
        novalidate
        @submit.prevent="onSubmit"
      >
        <VdStack
          gap="l"
          align="start"
        >
          <VdRadioGroup
            ref="reasonGroup"
            v-model="reason"
            legend="Hvorfor vil du si opp?"
            :options="reasons"
            :error="reasonError"
            required
          />
          <VdButton
            ref="continueButton"
            type="submit"
            variant="primary"
            :loading="saving"
            loading-label="Sier opp"
          >
            Gå videre
          </VdButton>
        </VdStack>
      </form>

      <VdStack
        v-else
        as="section"
        gap="s"
      >
        <VdHeading
          ref="receiptHeading"
          :level="2"
        >
          Abonnementet er sagt opp
        </VdHeading>
        <VdText>{{ cancellation.subscription }} avsluttes {{ cancellation.endDate }}. Du kan bruke abonnementet som før frem til da.</VdText>
      </VdStack>
    </VdStack>

    <VdDialog
      v-model:open="confirmOpen"
      title="Si opp abonnementet?"
      tone="danger"
      size="s"
      @close="onDialogClose"
    >
      <VdText>Abonnementet avsluttes {{ cancellation.endDate }}, og du mister mobilnummeret {{ cancellation.number }}. Det kan ikke angres etter den datoen.</VdText>
      <template #actions>
        <VdButton
          autofocus
          @click="confirmOpen = false"
        >
          Behold abonnementet
        </VdButton>
        <VdButton
          variant="danger"
          @click="confirmCancel"
        >
          Si opp abonnementet
        </VdButton>
      </template>
    </VdDialog>
  </div>
</template>

<style scoped>
.si-opp {
  max-inline-size: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-3xl) var(--vd-space-m);
}
</style>
