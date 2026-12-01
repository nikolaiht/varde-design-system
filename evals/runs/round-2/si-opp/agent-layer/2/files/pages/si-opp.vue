<script setup lang="ts">
import { VdAlert, VdButton, VdCard, VdDialog, VdHeading, VdRadioGroup, VdStack, VdText } from '@varde/vue'
import { nextTick, ref, useTemplateRef, watch } from 'vue'
import { cancelSubscription, getCancellation, type Reason } from '~/data/si-opp'

const scenario = useScenario()
const { data } = await useAsyncData(`si-opp-${scenario}`, () => getCancellation(scenario))

const options: { value: Reason; label: string }[] = [
  { value: 'price', label: 'Det er for dyrt' },
  { value: 'coverage', label: 'Dekningen er for dårlig' },
  { value: 'other-operator', label: 'Jeg bytter til en annen operatør' },
  { value: 'not-needed', label: 'Jeg trenger det ikke lenger' },
]

const reason = ref<string>()
const reasonError = ref<string>()
const confirmOpen = ref(false)
const saving = ref(false)
const cancelled = ref(false)
const saveError = ref<string>()

const reasonGroup = useTemplateRef<InstanceType<typeof VdRadioGroup>>('reasonGroup')
const nextButton = useTemplateRef<InstanceType<typeof VdButton>>('nextButton')
const receiptHeading = useTemplateRef<InstanceType<typeof VdHeading>>('receiptHeading')

let confirmed = false

watch(reason, (value) => {
  if (value !== undefined) reasonError.value = undefined
})

function goOn(): void {
  if (reason.value === undefined) {
    reasonError.value = 'Velg en grunn'
    reasonGroup.value?.focus()
    return
  }
  confirmed = false
  confirmOpen.value = true
}

function keep(): void {
  confirmOpen.value = false
}

async function onDialogClose(): Promise<void> {
  if (confirmed) return
  await nextTick()
  nextButton.value?.focus()
}

async function confirm(): Promise<void> {
  confirmed = true
  confirmOpen.value = false
  saveError.value = undefined
  saving.value = true
  const result = await cancelSubscription(reason.value as Reason, scenario)
  saving.value = false
  if (result.ok) {
    cancelled.value = true
    await nextTick()
    receiptHeading.value?.focus()
  }
  else {
    saveError.value = result.message
    await nextTick()
    nextButton.value?.focus()
  }
}
</script>

<template>
  <div class="si-opp">
    <VdStack gap="l">
      <VdHeading :level="1">
        Si opp abonnement
      </VdHeading>

      <VdCard
        v-if="data"
        as="section"
        heading="Abonnementet"
        :heading-level="2"
      >
        <VdStack gap="xs">
          <VdText weight="bold">
            {{ data.subscription }}
          </VdText>
          <VdText>{{ data.number }}</VdText>
        </VdStack>
      </VdCard>

      <VdAlert
        v-if="data && !cancelled"
        tone="warning"
        :title="`Du mister mobilnummeret ${data.number}`"
      >
        Abonnementet avsluttes {{ data.endDate }}. Etter det kan du ikke ringe, sende SMS eller bruke mobildata, og nummeret kan ikke hentes tilbake.
      </VdAlert>

      <VdAlert
        tone="danger"
        announce="assertive"
        :open="saveError !== undefined"
      >
        {{ saveError }}
      </VdAlert>

      <form
        v-if="!cancelled"
        novalidate
        @submit.prevent="goOn"
      >
        <VdStack
          gap="l"
          align="start"
        >
          <VdRadioGroup
            ref="reasonGroup"
            v-model="reason"
            legend="Hvorfor vil du si opp?"
            :options="options"
            :error="reasonError"
            required
          />
          <VdButton
            ref="nextButton"
            type="submit"
            variant="primary"
            :loading="saving"
            loading-label="Sier opp"
          >
            Gå videre
          </VdButton>
        </VdStack>
      </form>

      <VdStack
        v-else-if="data"
        as="section"
        gap="s"
      >
        <VdHeading
          ref="receiptHeading"
          :level="2"
        >
          Abonnementet er sagt opp
        </VdHeading>
        <VdText>{{ data.subscription }} avsluttes {{ data.endDate }}. Du kan bruke abonnementet som før frem til da.</VdText>
      </VdStack>
    </VdStack>

    <VdDialog
      v-if="data"
      v-model:open="confirmOpen"
      title="Si opp abonnementet?"
      tone="danger"
      size="s"
      @close="onDialogClose"
    >
      <VdText>Abonnementet avsluttes {{ data.endDate }}, og du mister mobilnummeret {{ data.number }}. Det kan ikke angres etter den datoen.</VdText>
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
  </div>
</template>

<style scoped>
.si-opp {
  max-inline-size: 40rem;
  margin-inline: auto;
  padding: var(--vd-space-l);
}
</style>
