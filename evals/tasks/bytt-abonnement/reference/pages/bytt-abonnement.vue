<script setup lang="ts">
import { VdAlert, VdButton, VdDialog, VdHeading, VdRadioGroup, VdStack, VdText } from '@varde/vue'
import { changePlan, getPlans } from '~/data/bytt-abonnement'

const scenario = useScenario()
const offer = await getPlans(scenario)
const current = offer.plans.find((plan) => plan.id === offer.currentPlanId)

// The plan the customer has is among the options, so the others can be compared with it, and
// its description says why it cannot be chosen.
const options = offer.plans.map((plan) => {
  const details = `${plan.dataGb} GB data, ${plan.pricePerMonth} kr/md.`
  const isCurrent = plan.id === offer.currentPlanId
  return { value: plan.id, label: plan.name, description: isCurrent ? `${details} Dette er abonnementet du har i dag.` : details, disabled: isCurrent }
})

const chosenId = ref<string>()
const chosen = computed(() => offer.plans.find((plan) => plan.id === chosenId.value))
const error = ref<string>()
const asking = ref(false)
const changing = ref(false)
const changedTo = ref('')
const failure = ref('')
const group = useTemplateRef('group')

/** What the chosen plan does to the price each month, in words. */
const priceChange = computed(() => {
  if (chosen.value === undefined || current === undefined) return undefined
  const difference = chosen.value.pricePerMonth - current.pricePerMonth
  return `Du betaler ${Math.abs(difference)} kr ${difference > 0 ? 'mer' : 'mindre'} per måned.`
})

// The error says to choose, so it is cleared when the customer has.
watch(chosenId, () => {
  error.value = undefined
})

function proceed() {
  // Both messages are closed first, so that the one this change ends in is read out again.
  changedTo.value = ''
  failure.value = ''
  if (chosen.value === undefined) {
    error.value = 'Velg et abonnement'
    group.value?.focus()
    return
  }
  asking.value = true
}

async function change() {
  const plan = chosen.value
  // The question is only asked when a plan is chosen, so there is one to change to.
  if (plan === undefined) return
  changing.value = true
  const result = await changePlan(plan.id, scenario)
  changing.value = false
  asking.value = false
  changedTo.value = result.ok ? plan.name : ''
  failure.value = result.ok ? '' : result.message
}
</script>

<template>
  <VdStack
    class="bytt-abonnement"
    gap="l"
  >
    <VdStack gap="s">
      <VdHeading :level="1">
        Bytt abonnement
      </VdHeading>
      <VdText>Gjelder mobilnummer {{ offer.number }}</VdText>
    </VdStack>
    <form
      novalidate
      @submit.prevent="proceed"
    >
      <VdStack gap="l">
        <VdRadioGroup
          ref="group"
          v-model="chosenId"
          legend="Hvilket abonnement vil du bytte til?"
          :options="options"
          :error="error"
          name="plan"
          required
        />
        <VdText v-if="priceChange">
          {{ priceChange }}
        </VdText>
        <!-- Both messages are in the page from the start, closed, so that opening one is read out. -->
        <VdAlert
          tone="success"
          announce="polite"
          :open="changedTo !== ''"
        >
          Du har byttet til {{ changedTo }}.
        </VdAlert>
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
            Fortsett
          </VdButton>
        </VdStack>
      </VdStack>
    </form>
    <VdDialog
      v-model:open="asking"
      :title="`Bytte til ${chosen?.name ?? ''}?`"
      size="s"
    >
      <VdText>{{ chosen?.name }} koster {{ chosen?.pricePerMonth }} kr/md. Byttet gjelder fra {{ offer.validFrom }}.</VdText>
      <template #actions>
        <VdButton
          autofocus
          @click="asking = false"
        >
          Avbryt
        </VdButton>
        <VdButton
          variant="primary"
          :loading="changing"
          loading-label="Bytter"
          @click="change"
        >
          Bytt
        </VdButton>
      </template>
    </VdDialog>
  </VdStack>
</template>

<style scoped>
.bytt-abonnement {
  max-inline-size: var(--vd-size-content-max);
  padding: var(--vd-space-l);
}
</style>
