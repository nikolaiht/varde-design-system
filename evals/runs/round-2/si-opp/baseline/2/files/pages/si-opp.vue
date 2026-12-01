<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { cancelSubscription, getCancellation, type Reason } from '~/data/si-opp'

const scenario = useScenario()

const { data: cancellation } = await useAsyncData(`si-opp-${scenario}`, () => getCancellation(scenario))

const reasons: { value: Reason; label: string }[] = [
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
const done = ref(false)

const reasonGroup = ref<{ focus: () => void } | null>(null)
const continueButton = ref<{ focus: () => void } | null>(null)
const receiptHeading = ref<{ focus: () => void } | null>(null)

watch(reason, (value) => {
  if (value) reasonError.value = ''
})

function isReason(value: string | undefined): value is Reason {
  return reasons.some((option) => option.value === value)
}

function onContinue() {
  if (!isReason(reason.value)) {
    reasonError.value = 'Velg en grunn'
    reasonGroup.value?.focus()
    return
  }
  confirmOpen.value = true
}

// Lukkes spørsmålet uten at kunden bekrefter (knappen «Behold abonnementet» eller Escape),
// skal fokus tilbake til knappen for å gå videre.
let confirming = false
watch(confirmOpen, async (open) => {
  if (open || confirming) return
  await nextTick()
  continueButton.value?.focus()
})

function keep() {
  confirmOpen.value = false
}

async function confirm() {
  if (!isReason(reason.value)) return
  confirming = true
  confirmOpen.value = false
  saveError.value = ''
  saving.value = true
  try {
    const result = await cancelSubscription(reason.value, scenario)
    if (result.ok) {
      done.value = true
      await nextTick()
      receiptHeading.value?.focus()
    } else {
      saveError.value = result.message
      await nextTick()
      continueButton.value?.focus()
    }
  } finally {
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
          <VdStack gap="xs">
            <VdText
              as="p"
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
          tone="warning"
          :title="`Du mister mobilnummeret ${cancellation.number}`"
        >
          Abonnementet avsluttes {{ cancellation.endDate }}. Etter det kan du ikke ringe, sende SMS eller bruke mobildata, og nummeret kan ikke hentes tilbake.
        </VdAlert>

        <VdAlert
          tone="danger"
          announce="assertive"
          :open="!!saveError"
        >
          {{ saveError }}
        </VdAlert>

        <section
          v-if="done"
          class="si-opp__receipt"
        >
          <VdStack gap="s">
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
        </section>

        <form
          v-else
          novalidate
          @submit.prevent="onContinue"
        >
          <VdStack gap="l">
            <VdRadioGroup
              ref="reasonGroup"
              v-model="reason"
              legend="Hvorfor vil du si opp?"
              required
              :options="reasons"
              :error="reasonError || undefined"
            />
            <div>
              <VdButton
                ref="continueButton"
                variant="primary"
                type="submit"
                :loading="saving"
              >
                Gå videre
              </VdButton>
            </div>
          </VdStack>
        </form>

        <VdDialog
          v-model:open="confirmOpen"
          title="Si opp abonnementet?"
          tone="danger"
          size="s"
        >
          <VdText as="p">
            Abonnementet avsluttes {{ cancellation.endDate }}, og du mister mobilnummeret {{ cancellation.number }}. Det kan ikke angres etter den datoen.
          </VdText>
          <template #actions>
            <VdButton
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
  padding: var(--vd-space-xl) var(--vd-space-m);
}
</style>
