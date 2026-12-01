<script setup lang="ts">
import { VdAlert, VdButton, VdDialog, VdHeading, VdRadioGroup, VdStack, VdText } from '@varde/vue'
import { computed, ref, watch } from 'vue'
import { changePlan, getPlans } from '~/data/bytt-abonnement'
import type { PlanOffer, SaveResult } from '~/data/bytt-abonnement'

const scenario = useScenario()
const offer = ref<PlanOffer>(await getPlans(scenario))

const selectedId = ref<string>()
const error = ref<string>()
const confirmOpen = ref(false)
const saving = ref(false)
const result = ref<SaveResult>()
const resultPlanName = ref('')

const radioGroup = ref<InstanceType<typeof VdRadioGroup> | null>(null)

const currentPlan = computed(() => offer.value.plans.find((plan) => plan.id === offer.value.currentPlanId))
const selectedPlan = computed(() => offer.value.plans.find((plan) => plan.id === selectedId.value))

const options = computed(() =>
  offer.value.plans.map((plan) => {
    const facts = `${plan.dataGb} GB data, ${plan.pricePerMonth} kr/md.`
    const isCurrent = plan.id === offer.value.currentPlanId
    return {
      value: plan.id,
      label: plan.name,
      description: isCurrent ? `${facts} Dette er abonnementet du har i dag.` : facts,
      disabled: isCurrent,
    }
  }),
)

const priceLine = computed(() => {
  if (!selectedPlan.value || !currentPlan.value) return ''
  const difference = selectedPlan.value.pricePerMonth - currentPlan.value.pricePerMonth
  if (difference > 0) return `Du betaler ${difference} kr mer per måned.`
  if (difference < 0) return `Du betaler ${-difference} kr mindre per måned.`
  return 'Du betaler det samme per måned.'
})

watch(selectedId, (value) => {
  if (value) error.value = undefined
})

function onSubmit() {
  if (!selectedPlan.value) {
    error.value = 'Velg et abonnement'
    radioGroup.value?.focus()
    return
  }
  confirmOpen.value = true
}

async function onConfirm() {
  const plan = selectedPlan.value
  if (!plan) return
  confirmOpen.value = false
  result.value = undefined
  saving.value = true
  try {
    resultPlanName.value = plan.name
    result.value = await changePlan(plan.id, scenario)
  }
  finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="bytt-abonnement">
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
        Du har byttet til {{ resultPlanName }}.
      </VdAlert>
      <VdAlert
        tone="danger"
        announce="assertive"
        :open="result?.ok === false"
      >
        {{ result && !result.ok ? result.message : '' }}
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
            ref="radioGroup"
            v-model="selectedId"
            legend="Hvilket abonnement vil du bytte til?"
            :options="options"
            :error="error"
            required
          />
          <div aria-live="polite">
            <VdText v-if="priceLine">
              {{ priceLine }}
            </VdText>
          </div>
          <VdButton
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
    >
      <VdText>
        {{ selectedPlan?.name }} koster {{ selectedPlan?.pricePerMonth }} kr/md.
        Byttet gjelder fra {{ offer.validFrom }}.
      </VdText>
      <template #actions>
        <VdButton
          autofocus
          @click="confirmOpen = false"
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
  padding: var(--vd-space-l) var(--vd-space-m);
}
</style>
