<script setup lang="ts">
import { ref, watch, nextTick, useTemplateRef } from 'vue'
import { cancelSubscription, getCancellation, type Reason } from '~/data/si-opp'

const scenario = useScenario()

const { data: cancellation } = await useAsyncData(`si-opp-${scenario}`, () => getCancellation(scenario))

const reasonOptions: { value: Reason; label: string }[] = [
  { value: 'price', label: 'Det er for dyrt' },
  { value: 'coverage', label: 'Dekningen er for dårlig' },
  { value: 'other-operator', label: 'Jeg bytter til en annen operatør' },
  { value: 'not-needed', label: 'Jeg trenger det ikke lenger' },
]

const reason = ref<string | undefined>(undefined)
const reasonError = ref('')
const confirmOpen = ref(false)
const saving = ref(false)
const saveError = ref('')
const cancelled = ref(false)

const reasonGroup = useTemplateRef<{ focus: () => void }>('reasonGroup')
const continueButton = useTemplateRef<{ focus: () => void }>('continueButton')
const receiptHeading = useTemplateRef<{ focus: () => void }>('receiptHeading')

// Set while the customer confirms, so closing the dialog does not send focus back to the form.
let confirming = false

watch(reason, (value) => {
  if (value) reasonError.value = ''
})

function isReason(value: string | undefined): value is Reason {
  return reasonOptions.some(option => option.value === value)
}

function onContinue() {
  if (saving.value) return
  if (!isReason(reason.value)) {
    reasonError.value = 'Velg en grunn'
    reasonGroup.value?.focus()
    return
  }
  saveError.value = ''
  confirmOpen.value = true
}

function keep() {
  confirmOpen.value = false
}

function onDialogClose() {
  if (confirming) return
  nextTick(() => continueButton.value?.focus())
}

async function confirm() {
  if (!isReason(reason.value)) return
  const chosen = reason.value
  confirming = true
  confirmOpen.value = false
  saving.value = true
  try {
    const result = await cancelSubscription(chosen, scenario)
    if (result.ok) {
      cancelled.value = true
      await nextTick()
      receiptHeading.value?.focus()
    }
    else {
      saveError.value = result.message
      await nextTick()
      continueButton.value?.focus()
    }
  }
  finally {
    saving.value = false
    confirming = false
  }
}
</script>

<template>
  <div class="si-opp">
    <VdStack gap="l">
      <VdHeading :level="1">
        Si opp abonnement
      </VdHeading>

      <template v-if="cancellation">
        <VdCard surface="subtle">
          <VdStack gap="2xs">
            <VdText
              as="p"
              size="l"
              weight="bold"
            >
              {{ cancellation.subscription }}
            </VdText>
            <VdText
              as="p"
              tone="subtle"
            >
              {{ cancellation.number }}
            </VdText>
          </VdStack>
        </VdCard>

        <VdAlert
          v-if="!cancelled"
          tone="warning"
          :title="`Du mister mobilnummeret ${cancellation.number}`"
        >
          Abonnementet avsluttes {{ cancellation.endDate }}. Etter det kan du ikke ringe, sende SMS eller bruke mobildata, og nummeret kan ikke hentes tilbake.
        </VdAlert>

        <VdAlert
          tone="danger"
          announce="assertive"
          :open="saveError !== '' && !cancelled"
        >
          {{ saveError }}
        </VdAlert>

        <form
          v-if="!cancelled"
          novalidate
          @submit.prevent="onContinue"
        >
          <VdStack
            gap="l"
            align="start"
          >
            <VdRadioGroup
              ref="reasonGroup"
              v-model="reason"
              legend="Hvorfor vil du si opp?"
              :options="reasonOptions"
              :error="reasonError || undefined"
              required
            />
            <VdButton
              ref="continueButton"
              variant="primary"
              type="submit"
              :loading="saving"
            >
              Gå videre
            </VdButton>
          </VdStack>
        </form>

        <VdStack
          v-else
          gap="s"
        >
          <VdHeading
            ref="receiptHeading"
            :level="2"
          >
            Abonnementet er sagt opp
          </VdHeading>
          <VdText as="p">
            {{ cancellation.subscription }} avsluttes {{ cancellation.endDate }}. Du kan bruke abonnementet som før frem til da.
          </VdText>
        </VdStack>

        <VdDialog
          v-model:open="confirmOpen"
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
              variant="secondary"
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
  </div>
</template>

<style scoped>
.si-opp {
  max-inline-size: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-2xl) var(--vd-space-m);
}
</style>
