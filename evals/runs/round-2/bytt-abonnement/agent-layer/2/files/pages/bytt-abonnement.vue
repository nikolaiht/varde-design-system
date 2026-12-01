<script setup lang="ts">
import { VdAlert, VdButton, VdDialog, VdHeading, VdRadioGroup, VdStack, VdText } from '@varde/vue'
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { changePlan, getPlans } from '~/data/bytt-abonnement'

const scenario = useScenario()
const { data: offer } = await useAsyncData('bytt-abonnement', () => getPlans(scenario))

const selectedId = ref<string>()
const error = ref<string>()
const confirmOpen = ref(false)
const saving = ref(false)
const result = ref<{ ok: true; message: string } | { ok: false; message: string }>()

const group = useTemplateRef<InstanceType<typeof VdRadioGroup>>('group')
const continueButton = useTemplateRef<InstanceType<typeof VdButton>>('continueButton')

const currentPlan = computed(() => offer.value?.plans.find((plan) => plan.id === offer.value?.currentPlanId))
const selectedPlan = computed(() => offer.value?.plans.find((plan) => plan.id === selectedId.value))

const options = computed(() =>
  (offer.value?.plans ?? []).map((plan) => {
    const details = `${plan.dataGb} GB data, ${plan.pricePerMonth} kr/md.`
    const isCurrent = plan.id === offer.value?.currentPlanId
    return {
      value: plan.id,
      label: plan.name,
      description: isCurrent ? `${details} Dette er abonnementet du har i dag.` : details,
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

watch(selectedId, (value) => {
  if (value) error.value = undefined
})

function submit(): void {
  if (!selectedPlan.value) {
    error.value = 'Velg et abonnement'
    group.value?.focus()
    return
  }
  error.value = undefined
  confirmOpen.value = true
}

async function confirm(): Promise<void> {
  const plan = selectedPlan.value
  confirmOpen.value = false
  if (!plan) return
  result.value = undefined
  saving.value = true
  try {
    const response = await changePlan(plan.id, scenario)
    result.value = response.ok
      ? { ok: true, message: `Du har byttet til ${plan.name}.` }
      : { ok: false, message: response.message }
  } finally {
    saving.value = false
  }
}

async function onDialogClose(): Promise<void> {
  // Escape, the close button and «Avbryt» all leave the choice as it is.
  // Focus goes back to «Fortsett» however the dialog was opened.
  await nextTick()
  continueButton.value?.focus()
}
</script>

<template>
  <main class="page">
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
        :open="result?.ok === true"
      >
        {{ result?.ok ? result.message : '' }}
      </VdAlert>
      <VdAlert
        tone="danger"
        announce="assertive"
        :open="result?.ok === false"
      >
        {{ result && !result.ok ? result.message : '' }}
      </VdAlert>

      <form
        v-if="offer"
        novalidate
        @submit.prevent="submit"
      >
        <VdStack
          gap="m"
          align="start"
        >
          <VdRadioGroup
            ref="group"
            v-model="selectedId"
            class="choice"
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
              v-if="priceLine"
              weight="medium"
            >
              {{ priceLine }}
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
      v-if="selectedPlan && offer"
      v-model:open="confirmOpen"
      :title="`Bytte til ${selectedPlan.name}?`"
      size="s"
      @close="onDialogClose"
    >
      <VdText>
        {{ selectedPlan.name }} koster {{ selectedPlan.pricePerMonth }} kr/md.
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
          @click="confirm"
        >
          Bytt
        </VdButton>
      </template>
    </VdDialog>
  </main>
</template>

<style scoped>
.page {
  max-inline-size: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-l) var(--vd-space-m);
}

.choice,
.price-line {
  inline-size: 100%;
}
</style>
