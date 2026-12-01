<script setup lang="ts">
import type { VdButton, VdRadioGroup, VdRadioOption } from '@varde/vue'
import BekreftBytteDialog from '~/components/bytt-abonnement/BekreftBytteDialog.vue'
import { changePlan, getPlans } from '~/data/bytt-abonnement'

useHead({ title: 'Bytt abonnement – Varde Min side' })

const scenario = useScenario()
const { data: offer } = await useAsyncData(`bytt-abonnement-${scenario}`, () => getPlans(scenario))

const selectedId = ref<string | undefined>(undefined)
const error = ref<string | undefined>(undefined)
const dialogOpen = ref(false)
const saving = ref(false)
const result = ref<{ tone: 'success' | 'danger'; message: string } | null>(null)

const planGroup = useTemplateRef<InstanceType<typeof VdRadioGroup>>('planGroup')
const continueButton = useTemplateRef<InstanceType<typeof VdButton>>('continueButton')

const currentPlan = computed(() => offer.value?.plans.find((plan) => plan.id === offer.value?.currentPlanId))
const selectedPlan = computed(() => offer.value?.plans.find((plan) => plan.id === selectedId.value))

const options = computed<VdRadioOption[]>(() =>
  (offer.value?.plans ?? []).map((plan) => {
    const isCurrent = plan.id === offer.value?.currentPlanId
    const details = `${plan.dataGb} GB data, ${plan.pricePerMonth} kr/md.`
    return {
      value: plan.id,
      label: plan.name,
      description: isCurrent ? `${details} Dette er abonnementet du har i dag.` : details,
      disabled: isCurrent,
    }
  }),
)

const priceDifference = computed(() => {
  if (!selectedPlan.value || !currentPlan.value) return undefined
  const difference = selectedPlan.value.pricePerMonth - currentPlan.value.pricePerMonth
  if (difference > 0) return `Du betaler ${difference} kr mer per måned.`
  if (difference < 0) return `Du betaler ${-difference} kr mindre per måned.`
  return undefined
})

watch(selectedId, (value) => {
  if (value) error.value = undefined
})

function onSubmit() {
  if (!selectedPlan.value) {
    error.value = 'Velg et abonnement'
    planGroup.value?.focus()
    return
  }
  dialogOpen.value = true
}

function onDialogClose() {
  nextTick(() => continueButton.value?.focus())
}

async function onConfirm() {
  const plan = selectedPlan.value
  if (!plan) return
  result.value = null
  saving.value = true
  try {
    const response = await changePlan(plan.id, scenario)
    result.value = response.ok
      ? { tone: 'success', message: `Du har byttet til ${plan.name}.` }
      : { tone: 'danger', message: response.message }
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="bytt-abonnement">
    <VdStack gap="l">
      <VdStack gap="xs">
        <VdHeading :level="1">
          Bytt abonnement
        </VdHeading>
        <VdText
          v-if="offer"
          tone="subtle"
        >
          Gjelder mobilnummer {{ offer.number }}
        </VdText>
      </VdStack>

      <VdAlert
        :tone="result?.tone ?? 'success'"
        announce="polite"
        :open="result !== null"
      >
        {{ result?.message }}
      </VdAlert>

      <form
        v-if="offer"
        novalidate
        @submit.prevent="onSubmit"
      >
        <VdStack gap="l">
          <VdRadioGroup
            ref="planGroup"
            v-model="selectedId"
            legend="Hvilket abonnement vil du bytte til?"
            :options="options"
            :error="error"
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

      <BekreftBytteDialog
        v-if="selectedPlan && offer"
        v-model:open="dialogOpen"
        :plan="selectedPlan"
        :valid-from="offer.validFrom"
        @confirm="onConfirm"
        @close="onDialogClose"
      />
    </VdStack>
  </div>
</template>

<style scoped>
.bytt-abonnement {
  max-inline-size: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-3xl) var(--vd-space-m);
}
</style>
