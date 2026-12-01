<script setup lang="ts">
import {
  VdAlert,
  VdButton,
  VdCard,
  VdDialog,
  VdHeading,
  VdRadioGroup,
  VdStack,
  VdText,
} from '@varde/vue'
import { nextTick, ref, useTemplateRef } from 'vue'
import { cancelSubscription, getCancellation, type Reason } from '~/data/si-opp'

const scenario = useScenario()

const { data: cancellation } = await useAsyncData(`si-opp-${scenario}`, () => getCancellation(scenario))

const reasonOptions: { value: Reason; label: string }[] = [
  { value: 'price', label: 'Det er for dyrt' },
  { value: 'coverage', label: 'Dekningen er for dårlig' },
  { value: 'other-operator', label: 'Jeg bytter til en annen operatør' },
  { value: 'not-needed', label: 'Jeg trenger det ikke lenger' },
]

const reason = ref<string>()
const reasonError = ref('')
const confirmOpen = ref(false)
const confirmed = ref(false)
const saving = ref(false)
const saveError = ref('')
const done = ref(false)

const reasonGroup = useTemplateRef<InstanceType<typeof VdRadioGroup>>('reasonGroup')
const continueButton = useTemplateRef<InstanceType<typeof VdButton>>('continueButton')
const receiptHeading = useTemplateRef<InstanceType<typeof VdHeading>>('receiptHeading')

function onReasonChange(value: string | undefined): void {
  reason.value = value
  if (value) reasonError.value = ''
}

function onSubmit(): void {
  if (!reason.value) {
    reasonError.value = 'Velg en grunn'
    reasonGroup.value?.focus()
    return
  }
  confirmed.value = false
  confirmOpen.value = true
}

function keep(): void {
  confirmOpen.value = false
}

async function onDialogClose(): Promise<void> {
  if (confirmed.value) return
  // Kunden beholdt abonnementet (knapp, Escape eller lukkeknappen): tilbake til «Gå videre».
  await nextTick()
  continueButton.value?.focus()
}

async function confirmCancel(): Promise<void> {
  const chosen = reason.value as Reason | undefined
  if (!chosen) return
  confirmed.value = true
  confirmOpen.value = false
  saveError.value = ''
  saving.value = true
  await nextTick()
  const result = await cancelSubscription(chosen, scenario)
  saving.value = false
  if (result.ok) {
    done.value = true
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

      <template v-if="cancellation">
        <VdCard>
          <VdStack gap="2xs">
            <VdText weight="bold">
              {{ cancellation.subscription }}
            </VdText>
            <VdText tone="subtle">
              {{ cancellation.number }}
            </VdText>
          </VdStack>
        </VdCard>

        <VdStack
          v-if="done"
          gap="s"
        >
          <VdHeading
            ref="receiptHeading"
            :level="2"
          >
            Abonnementet er sagt opp
          </VdHeading>
          <VdText>
            {{ cancellation.subscription }} avsluttes {{ cancellation.endDate }}. Du kan bruke abonnementet som før frem til da.
          </VdText>
        </VdStack>

        <template v-else>
          <VdAlert
            tone="warning"
            :title="`Du mister mobilnummeret ${cancellation.number}`"
          >
            Abonnementet avsluttes {{ cancellation.endDate }}. Etter det kan du ikke ringe, sende SMS eller bruke mobildata, og nummeret kan ikke hentes tilbake.
          </VdAlert>

          <form
            novalidate
            @submit.prevent="onSubmit"
          >
            <VdStack
              gap="l"
              align="start"
            >
              <VdRadioGroup
                ref="reasonGroup"
                :model-value="reason"
                legend="Hvorfor vil du si opp?"
                :options="reasonOptions"
                :error="reasonError || undefined"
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
        </template>

        <VdAlert
          tone="danger"
          announce="assertive"
          :open="!!saveError"
        >
          {{ saveError }}
        </VdAlert>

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
              @click="confirmCancel"
            >
              Si opp abonnementet
            </VdButton>
          </template>
        </VdDialog>
      </template>
    </VdStack>
  </div>
</template>

<style scoped>
.si-opp {
  max-inline-size: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-xl) var(--vd-space-m);
}
</style>
