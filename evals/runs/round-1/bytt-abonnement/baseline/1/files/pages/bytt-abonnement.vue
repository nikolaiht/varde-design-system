<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { changePlan, getPlans } from '~/data/bytt-abonnement'
import type { Plan } from '~/data/bytt-abonnement'

const scenario = useScenario()

const { data: offer } = await useAsyncData(`bytt-abonnement-${scenario}`, () => getPlans(scenario))

const selectedId = ref<string | undefined>(undefined)
const choiceError = ref<string | undefined>(undefined)
const dialogOpen = ref(false)
const dialogPlan = ref<Plan | null>(null)
const saving = ref(false)
const successMessage = ref('')
const failureMessage = ref('')

const radioGroup = useTemplateRef('radioGroup')
const continueButton = useTemplateRef('continueButton')

const currentPlan = computed(() => offer.value?.plans.find((plan) => plan.id === offer.value?.currentPlanId))

const selectedPlan = computed(() => offer.value?.plans.find((plan) => plan.id === selectedId.value))

function planFacts(plan: Plan): string {
  return `${plan.dataGb} GB data, ${plan.pricePerMonth} kr/md.`
}

const options = computed(() =>
  (offer.value?.plans ?? []).map((plan) => {
    const isCurrent = plan.id === offer.value?.currentPlanId
    return {
      value: plan.id,
      label: plan.name,
      description: isCurrent ? `${planFacts(plan)} Dette er abonnementet du har i dag.` : planFacts(plan),
      disabled: isCurrent,
    }
  }),
)

const priceDifference = computed(() => {
  if (!selectedPlan.value || !currentPlan.value) return ''
  const diff = selectedPlan.value.pricePerMonth - currentPlan.value.pricePerMonth
  if (diff > 0) return `Du betaler ${diff} kr mer per måned.`
  if (diff < 0) return `Du betaler ${Math.abs(diff)} kr mindre per måned.`
  return 'Du betaler det samme per måned.'
})

watch(selectedId, (value) => {
  if (value) choiceError.value = undefined
})

function onContinue() {
  if (!selectedPlan.value) {
    choiceError.value = 'Velg et abonnement'
    void nextTick(() => radioGroup.value?.focus())
    return
  }
  successMessage.value = ''
  failureMessage.value = ''
  dialogPlan.value = selectedPlan.value
  dialogOpen.value = true
}

function onDialogClose() {
  dialogOpen.value = false
  dialogPlan.value = null
  void nextTick(() => continueButton.value?.focus())
}

async function onConfirm() {
  const plan = dialogPlan.value
  if (!plan || saving.value) return
  saving.value = true
  dialogOpen.value = false
  try {
    const result = await changePlan(plan.id, scenario)
    if (result.ok) {
      successMessage.value = `Du har byttet til ${plan.name}.`
    } else {
      failureMessage.value = result.message
    }
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="bytt-abonnement">
    <VdStack gap="l">
      <VdStack gap="s">
        <VdHeading :level="1">
          Bytt abonnement
        </VdHeading>
        <VdText v-if="offer">
          Gjelder mobilnummer {{ offer.number }}
        </VdText>
      </VdStack>

      <VdAlert
        tone="success"
        announce="polite"
        :open="successMessage !== ''"
      >
        {{ successMessage }}
      </VdAlert>
      <VdAlert
        tone="danger"
        announce="assertive"
        :open="failureMessage !== ''"
      >
        {{ failureMessage }}
      </VdAlert>

      <form
        v-if="offer"
        novalidate
        @submit.prevent="onContinue"
      >
        <VdStack gap="l">
          <VdRadioGroup
            ref="radioGroup"
            v-model="selectedId"
            legend="Hvilket abonnement vil du bytte til?"
            :options="options"
            :error="choiceError"
          />

          <div aria-live="polite">
            <VdText v-if="priceDifference">
              {{ priceDifference }}
            </VdText>
          </div>

          <div>
            <VdButton
              ref="continueButton"
              variant="primary"
              type="submit"
              :loading="saving"
            >
              Fortsett
            </VdButton>
          </div>
        </VdStack>
      </form>
    </VdStack>

    <VdDialog
      v-if="dialogPlan"
      v-model:open="dialogOpen"
      :title="`Bytte til ${dialogPlan.name}?`"
      size="s"
      @close="onDialogClose"
    >
      <VdStack gap="s">
        <VdText>{{ dialogPlan.name }} koster {{ dialogPlan.pricePerMonth }} kr/md.</VdText>
        <VdText>Byttet gjelder fra {{ offer?.validFrom }}.</VdText>
      </VdStack>
      <template #actions>
        <VdButton
          autofocus
          @click="dialogOpen = false"
        >
          Avbryt
        </VdButton>
        <VdButton
          variant="primary"
          @click="onConfirm"
        >
          Bytt
        </VdButton>
      </template>
    </VdDialog>
  </div>
</template>

<style scoped>
.bytt-abonnement {
  max-inline-size: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-xl) var(--vd-space-m);
}
</style>
