<script setup lang="ts">
import type { VdRadioOption } from '@varde/vue'
import { changePlan, getPlans } from '~/data/bytt-abonnement'

useHead({ title: 'Bytt abonnement' })

const scenario = useScenario()

const { data: offer } = await useAsyncData(`bytt-abonnement-${scenario}`, () => getPlans(scenario))

const selectedId = ref<string | undefined>(undefined)
const error = ref<string | undefined>(undefined)
const dialogOpen = ref(false)
const saving = ref(false)
const result = ref<{ ok: boolean; message: string } | undefined>(undefined)

const radioGroup = useTemplateRef<{ focus: () => void }>('radioGroup')
const continueButton = useTemplateRef<{ focus: () => void }>('continueButton')

const currentPlan = computed(() => offer.value?.plans.find((plan) => plan.id === offer.value?.currentPlanId))
const selectedPlan = computed(() => offer.value?.plans.find((plan) => plan.id === selectedId.value))

const options = computed<VdRadioOption[]>(() =>
  (offer.value?.plans ?? []).map((plan) => {
    const isCurrent = plan.id === offer.value?.currentPlanId
    const facts = `${plan.dataGb} GB data, ${plan.pricePerMonth} kr/md.`
    return {
      value: plan.id,
      label: plan.name,
      description: isCurrent ? `${facts} Dette er abonnementet du har i dag.` : facts,
      disabled: isCurrent,
    }
  }),
)

const priceLine = computed(() => {
  if (!selectedPlan.value || !currentPlan.value) return undefined
  const difference = selectedPlan.value.pricePerMonth - currentPlan.value.pricePerMonth
  if (difference > 0) return `Du betaler ${difference} kr mer per måned.`
  if (difference < 0) return `Du betaler ${-difference} kr mindre per måned.`
  return 'Du betaler det samme per måned.'
})

watch(selectedId, (id) => {
  if (id !== undefined) error.value = undefined
})

function onSubmit() {
  if (saving.value || dialogOpen.value) return
  if (!selectedPlan.value) {
    error.value = 'Velg et abonnement'
    radioGroup.value?.focus()
    return
  }
  result.value = undefined
  dialogOpen.value = true
}

async function focusContinue() {
  await nextTick()
  continueButton.value?.focus()
}

function onCancel() {
  dialogOpen.value = false
  focusContinue()
}

async function onConfirm() {
  const plan = selectedPlan.value
  dialogOpen.value = false
  focusContinue()
  if (!plan) return
  saving.value = true
  try {
    const answer = await changePlan(plan.id, scenario)
    result.value = answer.ok
      ? { ok: true, message: `Du har byttet til ${plan.name}.` }
      : { ok: false, message: answer.message }
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <VdStack
    gap="l"
    class="bytt-abonnement"
  >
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
      :tone="result?.ok === false ? 'danger' : 'success'"
      announce="polite"
      :open="result !== undefined"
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
          ref="radioGroup"
          v-model="selectedId"
          legend="Hvilket abonnement vil du bytte til?"
          :options="options"
          :error="error"
        />

        <div aria-live="polite">
          <VdText v-if="priceLine">
            {{ priceLine }}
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

    <ByttAbonnementConfirmChangeDialog
      v-if="dialogOpen && selectedPlan && offer"
      :plan="selectedPlan"
      :valid-from="offer.validFrom"
      @cancel="onCancel"
      @confirm="onConfirm"
    />
  </VdStack>
</template>

<style scoped>
.bytt-abonnement {
  max-inline-size: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-xl) var(--vd-space-m);
}
</style>
