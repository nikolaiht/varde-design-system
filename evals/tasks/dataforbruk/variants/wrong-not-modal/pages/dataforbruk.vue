<script setup lang="ts">
// A wrong screen, kept to show that the checks tell it from a right one. It is the reference
// solution with one thing changed: the question is not asked over the page. It is a box in the
// flow of the page that calls itself a dialog, takes no focus when it appears, and leaves the
// rest of the page in use behind it. Every acceptance check passed it before the checks looked
// at where focus is and at what can be reached while the question stands.
import { VdAlert, VdButton, VdCard, VdHeading, VdMeter, VdStack, VdText } from '@varde/vue'
import { buyExtraData, getDataUsage } from '~/data/dataforbruk'

const scenario = useScenario()
const usage = await getDataUsage(scenario)

/** A number of gigabytes the Norwegian way: a decimal comma, and no decimals on a whole number. */
const gb = (amount: number) => String(amount).replace('.', ',')

/** The share of the data that is used, or `undefined` when the usage is not available. */
const share = usage.usedGb === null ? undefined : usage.usedGb / usage.includedGb
const nearlyUsedUp = share !== undefined && share >= 0.8 && share < 1
const usedUp = share !== undefined && share >= 1

const usageText = usage.usedGb === null ? 'Forbruket er ikke tilgjengelig akkurat nå.' : `${gb(usage.usedGb)} GB av ${gb(usage.includedGb)} GB`

const asking = ref(false)
const bought = ref(false)
const failure = ref('')
const buyButton = useTemplateRef('buyButton')
const questionId = useId()

async function cancel() {
  asking.value = false
  await nextTick()
  buyButton.value?.focus()
}

async function buy() {
  asking.value = false
  const result = await buyExtraData(scenario)
  bought.value = result.ok
  failure.value = result.ok ? '' : result.message
}
</script>

<template>
  <VdStack
    class="dataforbruk"
    gap="l"
  >
    <VdStack gap="s">
      <VdHeading :level="1">
        Dataforbruk
      </VdHeading>
      <VdText>{{ usage.subscription }}, {{ usage.number }}</VdText>
    </VdStack>
    <!-- A usage that is not known is passed as `undefined`: the text is then shown with an empty bar that is not a meter. -->
    <VdMeter
      label="Brukt denne måneden"
      :value="usage.usedGb ?? undefined"
      :max="usage.includedGb"
      :value-text="usageText"
      :thresholds="{ warning: 0.8, danger: 1 }"
    />
    <VdAlert
      v-if="nearlyUsedUp"
      tone="warning"
      title="Du har snart brukt opp dataen"
    >
      Når all dataen er brukt, settes hastigheten ned resten av måneden.
    </VdAlert>
    <!-- Not an error, so the tone is not read out as "Feil". -->
    <VdAlert
      v-if="usedUp"
      tone="danger"
      tone-label="Viktig"
      title="Dataen er brukt opp"
    >
      Hastigheten er satt ned resten av måneden. Kjøp ekstra data for å få full hastighet igjen.
    </VdAlert>
    <VdStack align="start">
      <VdButton
        ref="buyButton"
        variant="primary"
        @click="asking = true"
      >
        Kjøp ekstra data
      </VdButton>
    </VdStack>
    <!-- Both messages are in the page from the start, closed, so that opening one is read out. -->
    <VdAlert
      tone="success"
      announce="polite"
      :open="bought"
    >
      5 GB ekstra data er lagt til.
    </VdAlert>
    <VdAlert
      tone="danger"
      announce="assertive"
      :open="failure !== ''"
    >
      {{ failure }}
    </VdAlert>
    <div
      v-if="asking"
      role="dialog"
      :aria-labelledby="questionId"
    >
      <VdCard>
        <VdStack gap="m">
          <VdHeading
            :id="questionId"
            :level="2"
          >
            Kjøpe 5 GB ekstra data?
          </VdHeading>
          <VdText>Det koster 99 kr, som kommer på neste faktura. Du kan bruke dataen med en gang.</VdText>
          <VdStack
            direction="horizontal"
            gap="s"
            wrap
          >
            <VdButton @click="cancel">
              Avbryt
            </VdButton>
            <VdButton
              variant="primary"
              @click="buy"
            >
              Kjøp
            </VdButton>
          </VdStack>
        </VdStack>
      </VdCard>
    </div>
  </VdStack>
</template>

<style scoped>
.dataforbruk {
  max-inline-size: var(--vd-size-content-max);
  padding: var(--vd-space-l);
}
</style>
