<script setup lang="ts">
import { nextTick, ref, useTemplateRef, watch } from 'vue'
import { cancelSubscription, getCancellation, type Reason } from '~/data/si-opp'

const scenario = useScenario()

const { data: cancellation } = await useAsyncData(`si-opp-${scenario}`, () => getCancellation(scenario))

const reasonOptions: { value: Reason; label: string }[] = [
  { value: 'price', label: 'Det er for dyrt' },
  { value: 'coverage', label: 'Dekningen er for dårlig' },
  { value: 'other-operator', label: 'Jeg bytter til en annen operatør' },
  { value: 'not-needed', label: 'Jeg trenger det ikke lenger' },
]

const reason = ref<string | undefined>(undefined)
const reasonError = ref('')
const confirmOpen = ref(false)
const cancelling = ref(false)
const cancelled = ref(false)
const saveError = ref('')
const saveErrorOpen = ref(false)

const reasonGroup = useTemplateRef('reasonGroup')
const submitButton = useTemplateRef('submitButton')
const receipt = useTemplateRef('receipt')
const keepButton = useTemplateRef('keepButton')

watch(reason, (value) => {
  if (value) reasonError.value = ''
})

function isReason(value: string | undefined): value is Reason {
  return reasonOptions.some(option => option.value === value)
}

async function onSubmit() {
  if (!isReason(reason.value)) {
    reasonError.value = 'Velg en grunn'
    await nextTick()
    reasonGroup.value?.focus()
    return
  }
  confirmOpen.value = true
  await nextTick()
  keepButton.value?.focus()
}

async function keepSubscription() {
  confirmOpen.value = false
  await nextTick()
  submitButton.value?.focus()
}

function onDialogClose() {
  // Lukket med Escape eller lukkeknappen: det er det samme som å beholde abonnementet.
  if (!cancelling.value) void keepSubscription()
}

async function confirmCancellation() {
  if (!isReason(reason.value)) return
  cancelling.value = true
  confirmOpen.value = false
  // Tøm feilmeldingen først, slik at den blir lest opp på nytt om oppsigelsen går feil igjen.
  saveErrorOpen.value = false
  await nextTick()
  try {
    const result = await cancelSubscription(reason.value, scenario)
    if (result.ok) {
      cancelled.value = true
      await nextTick()
      receipt.value?.focus()
    }
    else {
      saveError.value = result.message
      saveErrorOpen.value = true
      await nextTick()
      submitButton.value?.focus()
    }
  }
  finally {
    cancelling.value = false
  }
}
</script>

<template>
  <VdStack gap="l">
    <VdHeading :level="1">
      Si opp abonnement
    </VdHeading>

    <template v-if="cancellation">
      <VdCard surface="subtle">
        <VdStack gap="2xs">
          <VdText
            as="p"
            size="l"
            weight="bold"
          >
            {{ cancellation.subscription }}
          </VdText>
          <VdText
            as="p"
            tone="subtle"
          >
            {{ cancellation.number }}
          </VdText>
        </VdStack>
      </VdCard>

      <VdAlert
        tone="warning"
        :title="`Du mister mobilnummeret ${cancellation.number}`"
      >
        Abonnementet avsluttes {{ cancellation.endDate }}. Etter det kan du ikke ringe, sende SMS eller bruke
        mobildata, og nummeret kan ikke hentes tilbake.
      </VdAlert>

      <VdAlert
        tone="danger"
        announce="assertive"
        :open="saveErrorOpen"
      >
        {{ saveError }}
      </VdAlert>

      <VdCard
        v-if="cancelled"
        ref="receipt"
        as="section"
        heading="Abonnementet er sagt opp"
        :heading-level="2"
      >
        <VdText as="p">
          {{ cancellation.subscription }} avsluttes {{ cancellation.endDate }}. Du kan bruke abonnementet som før
          frem til da.
        </VdText>
      </VdCard>

      <form
        v-else
        novalidate
        @submit.prevent="onSubmit"
      >
        <VdStack gap="l">
          <VdRadioGroup
            ref="reasonGroup"
            v-model="reason"
            legend="Hvorfor vil du si opp?"
            required
            :options="reasonOptions"
            :error="reasonError || undefined"
          />
          <VdStack align="start">
            <VdButton
              ref="submitButton"
              type="submit"
              variant="primary"
              :loading="cancelling"
              loading-label="Sier opp abonnementet"
            >
              Gå videre
            </VdButton>
          </VdStack>
        </VdStack>
      </form>

      <VdDialog
        v-if="confirmOpen"
        v-model:open="confirmOpen"
        title="Si opp abonnementet?"
        tone="danger"
        size="s"
        @close="onDialogClose"
      >
        <VdText as="p">
          Abonnementet avsluttes {{ cancellation.endDate }}, og du mister mobilnummeret {{ cancellation.number }}.
          Det kan ikke angres etter den datoen.
        </VdText>
        <template #actions>
          <VdButton
            ref="keepButton"
            variant="secondary"
            autofocus
            @click="keepSubscription"
          >
            Behold abonnementet
          </VdButton>
          <VdButton
            variant="danger"
            @click="confirmCancellation"
          >
            Si opp abonnementet
          </VdButton>
        </template>
      </VdDialog>
    </template>
  </VdStack>
</template>
