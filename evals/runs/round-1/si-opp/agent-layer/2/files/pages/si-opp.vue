<script setup lang="ts">
import { VdAlert, VdButton, VdCard, VdDialog, VdHeading, VdRadioGroup, VdStack, VdText } from '@varde/vue'
import { nextTick, ref, useTemplateRef } from 'vue'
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
const receipt = useTemplateRef<InstanceType<typeof VdHeading>>('receipt')

let confirmed = false

function onReasonChange(value: string | undefined): void {
  reason.value = value as Reason | undefined
  if (value) reasonError.value = undefined
}

function goOn(): void {
  if (!reason.value) {
    reasonError.value = 'Velg en grunn'
    reasonGroup.value?.focus()
    return
  }
  confirmed = false
  confirmOpen.value = true
}

function keep(): void {
  confirmOpen.value = false
}

async function onDialogClose(): Promise<void> {
  if (confirmed) return
  await nextTick()
  continueButton.value?.focus()
}

async function confirm(): Promise<void> {
  if (!reason.value) return
  confirmed = true
  confirmOpen.value = false
  saveError.value = undefined
  saving.value = true
  const result = await cancelSubscription(reason.value, scenario)
  saving.value = false
  if (result.ok) {
    cancelled.value = true
    await nextTick()
    receipt.value?.focus()
  }
  else {
    saveError.value = result.message
    await nextTick()
    continueButton.value?.focus()
  }
}
</script>

<template>
  <main class="si-opp">
    <VdStack gap="l">
      <VdHeading :level="1">
        Si opp abonnement
      </VdHeading>

      <VdCard>
        <VdStack gap="2xs">
          <VdText weight="bold">
            {{ cancellation.subscription }}
          </VdText>
          <VdText>{{ cancellation.number }}</VdText>
        </VdStack>
      </VdCard>

      <VdAlert
        tone="warning"
        :title="`Du mister mobilnummeret ${cancellation.number}`"
      >
        Abonnementet avsluttes {{ cancellation.endDate }}. Etter det kan du ikke ringe, sende SMS eller bruke mobildata, og nummeret kan ikke hentes tilbake.
      </VdAlert>

      <VdAlert
        tone="danger"
        announce="assertive"
        :open="Boolean(saveError)"
      >
        {{ saveError }}
      </VdAlert>

      <VdStack
        v-if="cancelled"
        as="section"
        gap="s"
      >
        <VdHeading
          ref="receipt"
          :level="2"
        >
          Abonnementet er sagt opp
        </VdHeading>
        <VdText>
          {{ cancellation.subscription }} avsluttes {{ cancellation.endDate }}. Du kan bruke abonnementet som før frem til da.
        </VdText>
      </VdStack>

      <form
        v-else
        novalidate
        @submit.prevent="goOn"
      >
        <VdStack
          gap="l"
          align="start"
        >
          <VdRadioGroup
            ref="reasonGroup"
            :model-value="reason"
            legend="Hvorfor vil du si opp?"
            :options="reasons"
            :error="reasonError"
            name="grunn"
            required
            @update:model-value="onReasonChange"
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
    </VdStack>

    <VdDialog
      v-model:open="confirmOpen"
      title="Si opp abonnementet?"
      tone="danger"
      size="s"
      @close="onDialogClose"
    >
      <VdText>
        Abonnementet avsluttes {{ cancellation.endDate }}, og du mister mobilnummeret {{ cancellation.number }}. Det kan ikke angres etter den datoen.
      </VdText>
      <template #actions>
        <VdButton
          autofocus
          @click="keep"
        >
          Behold abonnementet
        </VdButton>
        <VdButton
          variant="danger"
          @click="confirm"
        >
          Si opp abonnementet
        </VdButton>
      </template>
    </VdDialog>
  </main>
</template>

<style scoped>
.si-opp {
  max-inline-size: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-3xl) var(--vd-space-m);
}
</style>
