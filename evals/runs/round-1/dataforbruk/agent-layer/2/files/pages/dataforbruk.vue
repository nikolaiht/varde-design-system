<script setup lang="ts">
import { VdAlert, VdButton, VdCard, VdDialog, VdHeading, VdMeter, VdStack, VdText } from '@varde/vue'
import { computed, ref } from 'vue'
import { buyExtraData, getDataUsage } from '~/data/dataforbruk'

const scenario = useScenario()

const { data: usage } = await useAsyncData(`dataforbruk-${scenario}`, () => getDataUsage(scenario))

const gb = new Intl.NumberFormat('nb-NO', { maximumFractionDigits: 2 })

/** The usage as it is shown and read out: «4,1 GB av 10 GB». `null` when it is not known. */
const usageText = computed(() => {
  const u = usage.value
  if (!u || u.usedGb === null) return null
  return `${gb.format(u.usedGb)} GB av ${gb.format(u.includedGb)} GB`
})

const share = computed(() => {
  const u = usage.value
  if (!u || u.usedGb === null || u.includedGb <= 0) return null
  return u.usedGb / u.includedGb
})

const usedUp = computed(() => share.value !== null && share.value >= 1)
const nearlyUsedUp = computed(() => share.value !== null && share.value >= 0.8 && share.value < 1)

const confirmOpen = ref(false)
const buying = ref(false)
const bought = ref(false)
const failure = ref<string | null>(null)

async function buy(): Promise<void> {
  confirmOpen.value = false
  bought.value = false
  failure.value = null
  buying.value = true
  try {
    const result = await buyExtraData(scenario)
    if (result.ok) bought.value = true
    else failure.value = result.message
  }
  catch {
    failure.value = 'Kjøpet gikk ikke. Prøv igjen om litt.'
  }
  finally {
    buying.value = false
  }
}
</script>

<template>
  <VdStack gap="l">
    <VdHeading :level="1">
      Dataforbruk
    </VdHeading>

    <VdCard
      as="section"
      :heading="usage?.subscription ?? 'Abonnementet'"
      :heading-level="2"
    >
      <VdStack gap="m">
        <VdText
          v-if="usage"
          tone="subtle"
        >
          Mobilnummer {{ usage.number }}
        </VdText>

        <VdMeter
          v-if="usage && usageText !== null"
          label="Data brukt denne måneden"
          :value="usage.usedGb ?? undefined"
          :max="usage.includedGb"
          :value-text="usageText"
        />
        <VdText v-else>
          Forbruket er ikke tilgjengelig akkurat nå.
        </VdText>

        <VdAlert
          v-if="usedUp"
          tone="danger"
          title="Dataen er brukt opp"
          tone-label="Viktig"
        >
          Hastigheten er satt ned resten av måneden. Kjøp ekstra data for å få full hastighet igjen.
        </VdAlert>
        <VdAlert
          v-else-if="nearlyUsedUp"
          tone="warning"
          title="Du har snart brukt opp dataen"
        >
          Når all dataen er brukt, settes hastigheten ned resten av måneden.
        </VdAlert>
      </VdStack>

      <template #footer>
        <VdButton
          variant="primary"
          :loading="buying"
          loading-label="Kjøper"
          @click="confirmOpen = true"
        >
          Kjøp ekstra data
        </VdButton>
      </template>
    </VdCard>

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
      :open="failure !== null"
    >
      {{ failure }}
    </VdAlert>

    <VdDialog
      v-model:open="confirmOpen"
      title="Kjøpe 5 GB ekstra data?"
      size="s"
    >
      <VdText>Det koster 99 kr, som kommer på neste faktura. Du kan bruke dataen med en gang.</VdText>
      <template #actions>
        <VdButton
          autofocus
          @click="confirmOpen = false"
        >
          Avbryt
        </VdButton>
        <VdButton
          variant="primary"
          @click="buy"
        >
          Kjøp
        </VdButton>
      </template>
    </VdDialog>
  </VdStack>
</template>
