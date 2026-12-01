<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { changePlan, getPlans } from '~/data/bytt-abonnement'
import type { Plan } from '~/data/bytt-abonnement'
import type { VdRadioOption } from '@varde/vue'

const scenario = useScenario()
const { data: offer } = await useAsyncData('bytt-abonnement', () => getPlans(scenario))

const selectedId = ref<string | undefined>(undefined)
const choiceError = ref('')
const confirmOpen = ref(false)
const saving = ref(false)
const result = ref<{ ok: boolean; message: string } | null>(null)

const radioGroup = ref<{ focus: () => void } | null>(null)
const continueButton = ref<{ focus: () => void } | null>(null)

function planDetails(plan: Plan): string {
  return `${plan.dataGb} GB data, ${plan.pricePerMonth} kr/md.`
}

const currentPlan = computed(() => offer.value?.plans.find((plan) => plan.id === offer.value?.currentPlanId))
const selectedPlan = computed(() => offer.value?.plans.find((plan) => plan.id === selectedId.value))

const options = computed<VdRadioOption[]>(() =>
  (offer.value?.plans ?? []).map((plan) => {
    const isCurrent = plan.id === offer.value?.currentPlanId
    return {
      value: plan.id,
      label: plan.name,
      description: isCurrent ? `${planDetails(plan)} Dette er abonnementet du har i dag.` : planDetails(plan),
      disabled: isCurrent,
    }
  }),
)

const priceDifference = computed(() => {
  if (!selectedPlan.value || !currentPlan.value) return ''
  const difference = selectedPlan.value.pricePerMonth - currentPlan.value.pricePerMonth
  if (difference > 0) return `Du betaler ${difference} kr mer per måned.`
  if (difference < 0) return `Du betaler ${-difference} kr mindre per måned.`
  return 'Du betaler det samme per måned.'
})

watch(selectedId, (value) => {
  if (value) choiceError.value = ''
})

function onSubmit() {
  if (!selectedPlan.value) {
    choiceError.value = 'Velg et abonnement'
    radioGroup.value?.focus()
    return
  }
  confirmOpen.value = true
}

async function onCancel() {
  confirmOpen.value = false
  await nextTick()
  continueButton.value?.focus()
}

async function onConfirm() {
  const plan = selectedPlan.value
  if (!plan || saving.value) return
  saving.value = true
  confirmOpen.value = false
  result.value = null
  try {
    const response = await changePlan(plan.id, scenario)
    result.value = response.ok
      ? { ok: true, message: `Du har byttet til ${plan.name}.` }
      : { ok: false, message: response.message }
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
          as="p"
          tone="subtle"
        >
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
        announce="polite"
        :open="result?.ok === false"
      >
        {{ result?.ok === false ? result.message : '' }}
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
            :error="choiceError || undefined"
          />
          <VdText
            v-if="priceDifference"
            as="p"
            weight="medium"
          >
            {{ priceDifference }}
          </VdText>
          <div>
            <VdButton
              ref="continueButton"
              variant="primary"
              type="submit"
            >
              Fortsett
            </VdButton>
          </div>
        </VdStack>
      </form>
    </VdStack>

    <VdDialog
      v-if="selectedPlan"
      :open="confirmOpen"
      :title="`Bytte til ${selectedPlan.name}?`"
      size="s"
      @update:open="(value) => { if (!value && confirmOpen) onCancel() }"
    >
      <VdText as="p">
        {{ selectedPlan.name }} koster {{ selectedPlan.pricePerMonth }} kr/md.
        Byttet gjelder fra {{ offer?.validFrom }}.
      </VdText>
      <template #actions>
        <VdButton
          autofocus
          @click="onCancel"
        >
          Avbryt
        </VdButton>
        <VdButton
          variant="primary"
          :loading="saving"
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
