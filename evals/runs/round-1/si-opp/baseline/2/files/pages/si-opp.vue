<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { cancelSubscription, getCancellation, type Reason } from '~/data/si-opp'

interface Focusable { focus: () => void }

const scenario = useScenario()
const { data: cancellation } = await useAsyncData(`si-opp-${scenario}`, () => getCancellation(scenario))

const reasons: { value: Reason; label: string }[] = [
  { value: 'price', label: 'Det er for dyrt' },
  { value: 'coverage', label: 'Dekningen er for dårlig' },
  { value: 'other-operator', label: 'Jeg bytter til en annen operatør' },
  { value: 'not-needed', label: 'Jeg trenger det ikke lenger' },
]

const reason = ref<string | undefined>(undefined)
const reasonError = ref('')
const dialogOpen = ref(false)
const confirming = ref(false)
const saving = ref(false)
const saveError = ref('')
const cancelled = ref(false)

const reasonGroup = ref<Focusable | null>(null)
const nextButton = ref<Focusable | null>(null)
const receiptHeading = ref<Focusable | null>(null)

watch(reason, (value) => {
  if (value) reasonError.value = ''
})

function chosenReason(): Reason | undefined {
  return reasons.find(option => option.value === reason.value)?.value
}

async function onSubmit() {
  if (saving.value) return
  if (!chosenReason()) {
    reasonError.value = 'Velg en grunn'
    await nextTick()
    reasonGroup.value?.focus()
    return
  }
  confirming.value = false
  dialogOpen.value = true
}

async function keep() {
  dialogOpen.value = false
  await nextTick()
  nextButton.value?.focus()
}

async function onDialogClose() {
  if (confirming.value) return
  await nextTick()
  nextButton.value?.focus()
}

async function confirm() {
  const value = chosenReason()
  if (!value) return
  confirming.value = true
  dialogOpen.value = false
  saveError.value = ''
  saving.value = true
  try {
    const result = await cancelSubscription(value, scenario)
    if (result.ok) {
      cancelled.value = true
      await nextTick()
      receiptHeading.value?.focus()
    }
    else {
      saveError.value = result.message
      await nextTick()
      nextButton.value?.focus()
    }
  }
  finally {
    saving.value = false
    confirming.value = false
  }
}
</script>

<template>
  <VdStack
    gap="l"
    class="si-opp"
  >
    <VdHeading :level="1">
      Si opp abonnement
    </VdHeading>

    <template v-if="cancellation">
      <VdCard
        :heading="cancellation.subscription"
        :heading-level="2"
      >
        <VdText as="p">
          {{ cancellation.number }}
        </VdText>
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
        :open="!!saveError && !cancelled"
      >
        {{ saveError }}
      </VdAlert>

      <section
        v-if="cancelled"
        aria-labelledby="si-opp-kvittering"
      >
        <VdStack gap="s">
          <VdHeading
            id="si-opp-kvittering"
            ref="receiptHeading"
            :level="2"
          >
            Abonnementet er sagt opp
          </VdHeading>
          <VdText as="p">
            {{ cancellation.subscription }} avsluttes {{ cancellation.endDate }}. Du kan bruke abonnementet som før frem til da.
          </VdText>
        </VdStack>
      </section>

      <form
        v-else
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
            required
            :options="reasons"
            :error="reasonError || undefined"
          />
          <VdButton
            ref="nextButton"
            variant="primary"
            type="submit"
            :loading="saving"
          >
            Gå videre
          </VdButton>
        </VdStack>
      </form>

      <VdDialog
        v-model:open="dialogOpen"
        title="Si opp abonnementet?"
        tone="danger"
        size="s"
        @close="onDialogClose"
      >
        <VdText as="p">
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
    </template>
  </VdStack>
</template>

<style scoped>
.si-opp {
  max-inline-size: var(--vd-size-content-max);
  padding: var(--vd-space-xl) var(--vd-space-l);
}
</style>
