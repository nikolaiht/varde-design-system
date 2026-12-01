<script setup lang="ts">
import { VdAlert, VdButton, VdDialog, VdHeading, VdRadioGroup, VdStack, VdText } from '@varde/vue'
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { changePlan, getPlans, type Plan } from '~/data/bytt-abonnement'

const scenario = useScenario()
const offer = await getPlans(scenario)

const selectedId = ref<string>()
const error = ref<string>()
const confirmOpen = ref(false)
const saving = ref(false)
const result = ref<{ ok: true; planName: string } | { ok: false; message: string }>()

const planGroup = useTemplateRef<InstanceType<typeof VdRadioGroup>>('planGroup')
const continueButton = useTemplateRef<InstanceType<typeof VdButton>>('continueButton')

const currentPlan = offer.plans.find((plan) => plan.id === offer.currentPlanId)

function summary(plan: Plan): string {
  return `${plan.dataGb} GB data, ${plan.pricePerMonth} kr/md.`
}

const options = offer.plans.map((plan) => {
  const isCurrent = plan.id === offer.currentPlanId
  return {
    value: plan.id,
    label: plan.name,
    description: isCurrent ? `${summary(plan)} Dette er abonnementet du har i dag.` : summary(plan),
    disabled: isCurrent,
  }
})

const selectedPlan = computed(() => offer.plans.find((plan) => plan.id === selectedId.value))

const priceDifference = computed(() => {
  if (!selectedPlan.value || !currentPlan) return undefined
  const difference = selectedPlan.value.pricePerMonth - currentPlan.pricePerMonth
  if (difference > 0) return `Du betaler ${difference} kr mer per måned.`
  if (difference < 0) return `Du betaler ${-difference} kr mindre per måned.`
  return 'Du betaler det samme per måned.'
})

watch(selectedId, (value) => {
  if (value !== undefined) error.value = undefined
})

function onSubmit(): void {
  if (!selectedPlan.value) {
    error.value = 'Velg et abonnement'
    planGroup.value?.focus()
    return
  }
  confirmOpen.value = true
}

function cancel(): void {
  confirmOpen.value = false
}

async function onDialogClose(): Promise<void> {
  // However the dialog closes, focus goes back to the button that continues.
  await nextTick()
  continueButton.value?.focus()
}

async function confirm(): Promise<void> {
  const plan = selectedPlan.value
  confirmOpen.value = false
  if (!plan) return
  result.value = undefined
  saving.value = true
  try {
    const response = await changePlan(plan.id, scenario)
    result.value = response.ok ? { ok: true, planName: plan.name } : { ok: false, message: response.message }
  }
  finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="page">
    <VdStack gap="xl">
      <VdStack gap="s">
        <VdHeading :level="1">
          Bytt abonnement
        </VdHeading>
        <VdText>Gjelder mobilnummer {{ offer.number }}</VdText>
      </VdStack>

      <VdAlert
        tone="success"
        announce="polite"
        :open="result?.ok === true"
      >
        <template v-if="result?.ok">
          Du har byttet til {{ result.planName }}.
        </template>
      </VdAlert>
      <VdAlert
        tone="danger"
        announce="assertive"
        :open="result?.ok === false"
      >
        <template v-if="result && !result.ok">
          {{ result.message }}
        </template>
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
            ref="planGroup"
            v-model="selectedId"
            class="plans"
            legend="Hvilket abonnement vil du bytte til?"
            :options="options"
            :error="error"
            required
          />
          <div
            class="price-line"
            aria-live="polite"
          >
            <VdText
              v-if="priceDifference"
              weight="medium"
            >
              {{ priceDifference }}
            </VdText>
          </div>
          <VdButton
            ref="continueButton"
            type="submit"
            variant="primary"
            :loading="saving"
            loading-label="Bytter abonnement"
          >
            Fortsett
          </VdButton>
        </VdStack>
      </form>
    </VdStack>

    <VdDialog
      v-model:open="confirmOpen"
      :title="`Bytte til ${selectedPlan?.name ?? ''}?`"
      size="s"
      @close="onDialogClose"
    >
      <VdText v-if="selectedPlan">
        {{ selectedPlan.name }} koster {{ selectedPlan.pricePerMonth }} kr/md. Byttet gjelder fra {{ offer.validFrom }}.
      </VdText>
      <template #actions>
        <VdButton
          autofocus
          @click="cancel"
        >
          Avbryt
        </VdButton>
        <VdButton
          variant="primary"
          @click="confirm"
        >
          Bytt
        </VdButton>
      </template>
    </VdDialog>
  </div>
</template>

<style scoped>
.page {
  max-inline-size: var(--vd-size-content-max);
  padding: var(--vd-space-m);
}

.plans,
.price-line {
  align-self: stretch;
}
</style>
