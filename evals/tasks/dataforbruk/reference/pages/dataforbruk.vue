<script setup lang="ts">
import { VdAlert, VdButton, VdDialog, VdHeading, VdMeter, VdStack, VdText } from '@varde/vue'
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
const buying = ref(false)
const bought = ref(false)
const failure = ref('')

async function buy() {
  buying.value = true
  const result = await buyExtraData(scenario)
  buying.value = false
  asking.value = false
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
    <VdDialog
      v-model:open="asking"
      title="Kjøpe 5 GB ekstra data?"
      size="s"
    >
      <VdText>Det koster 99 kr, som kommer på neste faktura. Du kan bruke dataen med en gang.</VdText>
      <template #actions>
        <VdButton
          autofocus
          @click="asking = false"
        >
          Avbryt
        </VdButton>
        <VdButton
          variant="primary"
          :loading="buying"
          loading-label="Kjøper"
          @click="buy"
        >
          Kjøp
        </VdButton>
      </template>
    </VdDialog>
  </VdStack>
</template>

<style scoped>
.dataforbruk {
  max-inline-size: var(--vd-size-content-max);
  padding: var(--vd-space-l);
}
</style>
