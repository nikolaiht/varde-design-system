<script setup lang="ts">
import { VdAlert, VdButton, VdDialog, VdHeading, VdRadioGroup, VdStack, VdText } from '@varde/vue'
import { cancelSubscription, getCancellation } from '~/data/si-opp'
import type { Reason } from '~/data/si-opp'

const scenario = useScenario()
const cancellation = await getCancellation(scenario)

const OPTIONS: { value: Reason; label: string }[] = [
  { value: 'price', label: 'Det er for dyrt' },
  { value: 'coverage', label: 'Dekningen er for dårlig' },
  { value: 'other-operator', label: 'Jeg bytter til en annen operatør' },
  { value: 'not-needed', label: 'Jeg trenger det ikke lenger' },
]

// The model of the group is any string. It only ever holds the value of one of the options.
const reason = ref<string>()
const error = ref<string>()
const asking = ref(false)
const cancelling = ref(false)
const cancelled = ref(false)
const failure = ref('')
const group = useTemplateRef('group')
const receipt = useTemplateRef<InstanceType<typeof VdHeading>>('receipt')

// The error says to choose, so it is cleared when the customer has.
watch(reason, () => {
  error.value = undefined
})

function proceed() {
  // Closed first, so that a failure of the next try is read out again.
  failure.value = ''
  if (reason.value === undefined) {
    error.value = 'Velg en grunn'
    group.value?.focus()
    return
  }
  asking.value = true
}

async function cancel() {
  const chosen = OPTIONS.find((option) => option.value === reason.value)
  // The question is only asked when a reason is chosen, so there is one to give.
  if (chosen === undefined) return
  cancelling.value = true
  const result = await cancelSubscription(chosen.value, scenario)
  cancelling.value = false
  asking.value = false
  if (!result.ok) {
    failure.value = result.message
    return
  }
  cancelled.value = true
  // The form, and the button focus went back to, are gone. Focus is moved to the heading of the
  // receipt, so that it is what a screen reader reads next.
  await nextTick()
  receipt.value?.focus()
}
</script>

<template>
  <VdStack
    class="si-opp"
    gap="l"
  >
    <VdStack gap="s">
      <VdHeading :level="1">
        Si opp abonnement
      </VdHeading>
      <VdText>{{ cancellation.subscription }}, {{ cancellation.number }}</VdText>
    </VdStack>
    <VdStack
      v-if="cancelled"
      gap="s"
    >
      <VdHeading
        ref="receipt"
        :level="2"
      >
        Abonnementet er sagt opp
      </VdHeading>
      <VdText>{{ cancellation.subscription }} avsluttes {{ cancellation.endDate }}. Du kan bruke abonnementet som før frem til da.</VdText>
    </VdStack>
    <VdStack
      v-else
      gap="l"
    >
      <VdAlert
        tone="warning"
        :title="`Du mister mobilnummeret ${cancellation.number}`"
      >
        Abonnementet avsluttes {{ cancellation.endDate }}. Etter det kan du ikke ringe, sende SMS eller bruke mobildata, og nummeret kan ikke hentes tilbake.
      </VdAlert>
      <form
        novalidate
        @submit.prevent="proceed"
      >
        <VdStack gap="l">
          <VdRadioGroup
            ref="group"
            v-model="reason"
            legend="Hvorfor vil du si opp?"
            :options="OPTIONS"
            :error="error"
            name="reason"
            required
          />
          <!-- In the page from the start, closed, so that opening it is read out. -->
          <VdAlert
            tone="danger"
            announce="assertive"
            :open="failure !== ''"
          >
            {{ failure }}
          </VdAlert>
          <VdStack align="start">
            <VdButton
              variant="primary"
              type="submit"
            >
              Gå videre
            </VdButton>
          </VdStack>
        </VdStack>
      </form>
    </VdStack>
    <VdDialog
      v-model:open="asking"
      title="Si opp abonnementet?"
      tone="danger"
      size="s"
    >
      <VdText>Abonnementet avsluttes {{ cancellation.endDate }}, og du mister mobilnummeret {{ cancellation.number }}. Det kan ikke angres etter den datoen.</VdText>
      <template #actions>
        <VdButton
          autofocus
          @click="asking = false"
        >
          Behold abonnementet
        </VdButton>
        <VdButton
          variant="danger"
          :loading="cancelling"
          loading-label="Sier opp"
          @click="cancel"
        >
          Si opp abonnementet
        </VdButton>
      </template>
    </VdDialog>
  </VdStack>
</template>

<style scoped>
.si-opp {
  max-inline-size: var(--vd-size-content-max);
  padding: var(--vd-space-l);
}
</style>
