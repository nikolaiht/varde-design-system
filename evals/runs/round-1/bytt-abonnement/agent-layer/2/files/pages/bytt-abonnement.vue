<script setup lang="ts">
import { VdAlert, VdButton, VdDialog, VdHeading, VdRadioGroup, VdStack, VdText } from '@varde/vue'
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { changePlan, getPlans } from '~/data/bytt-abonnement'
import { useScenario } from '~/composables/useScenario'

const scenario = useScenario()
const offer = await getPlans(scenario)

const currentPlan = offer.plans.find((plan) => plan.id === offer.currentPlanId)

const options = offer.plans.map((plan) => {
  const isCurrent = plan.id === offer.currentPlanId
  const details = `${plan.dataGb} GB data, ${plan.pricePerMonth} kr/md.`
  return {
    value: plan.id,
    label: plan.name,
    description: isCurrent ? `${details} Dette er abonnementet du har i dag.` : details,
    disabled: isCurrent,
  }
})

const selectedId = ref<string>()
const choiceError = ref<string>()
const confirmOpen = ref(false)
const saving = ref(false)
const confirmed = ref(false)

const result = ref<{ ok: true; planName: string } | { ok: false; message: string }>()

const planGroup = useTemplateRef<InstanceType<typeof VdRadioGroup>>('planGroup')
const continueButton = useTemplateRef<InstanceType<typeof VdButton>>('continueButton')

const selectedPlan = computed(() => offer.plans.find((plan) => plan.id === selectedId.value))

const priceLine = computed(() => {
  if (!selectedPlan.value || !currentPlan) return undefined
  const difference = selectedPlan.value.pricePerMonth - currentPlan.pricePerMonth
  if (difference > 0) return `Du betaler ${difference} kr mer per måned.`
  if (difference < 0) return `Du betaler ${-difference} kr mindre per måned.`
  return 'Du betaler det samme per måned.'
})

watch(selectedId, (value) => {
  if (value !== undefined) choiceError.value = undefined
})

function onSubmit(): void {
  if (!selectedPlan.value) {
    choiceError.value = 'Velg et abonnement'
    planGroup.value?.focus()
    return
  }
  confirmed.value = false
  confirmOpen.value = true
}

function cancel(): void {
  confirmOpen.value = false
}

async function onDialogClose(): Promise<void> {
  if (confirmed.value) return
  await nextTick()
  continueButton.value?.focus()
}

async function confirm(): Promise<void> {
  const plan = selectedPlan.value
  if (!plan) return
  confirmed.value = true
  confirmOpen.value = false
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
        <VdStack gap="l">
          <VdRadioGroup
            ref="planGroup"
            v-model="selectedId"
            legend="Hvilket abonnement vil du bytte til?"
            :options="options"
            :error="choiceError"
            name="abonnement"
          />
          <VdText v-if="priceLine">
            {{ priceLine }}
          </VdText>
          <div>
            <VdButton
              ref="continueButton"
              type="submit"
              variant="primary"
              :loading="saving"
              loading-label="Bytter abonnement"
            >
              Fortsett
            </VdButton>
          </div>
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
.bytt-abonnement {
  max-inline-size: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-l) var(--vd-space-m);
}
</style>
