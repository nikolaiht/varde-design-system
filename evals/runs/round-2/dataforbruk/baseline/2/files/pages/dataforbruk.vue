<script setup lang="ts">
import { getDataUsage } from '~/data/dataforbruk'

const scenario = useScenario()

const { data: usage } = await useAsyncData(`dataforbruk-${scenario}`, () => getDataUsage(scenario))

const gb = new Intl.NumberFormat('nb-NO', { maximumFractionDigits: 2 })

const usedGb = computed(() => usage.value?.usedGb ?? null)
const includedGb = computed(() => usage.value?.includedGb ?? 0)

const usageText = computed(() =>
  usedGb.value === null ? '' : `${gb.format(usedGb.value)} GB av ${gb.format(includedGb.value)} GB`,
)

const isFull = computed(() => usedGb.value !== null && usedGb.value >= includedGb.value)
const isNearlyFull = computed(
  () => usedGb.value !== null && !isFull.value && usedGb.value >= includedGb.value * 0.8,
)

useHead({ title: 'Dataforbruk' })
</script>

<template>
  <div class="dataforbruk">
    <VdStack gap="l">
      <VdHeading :level="1">
        Dataforbruk
      </VdHeading>

      <VdCard
        v-if="usage"
        as="section"
        :heading="usage.subscription"
        :heading-level="2"
      >
        <VdStack gap="m">
          <VdText
            as="p"
            tone="subtle"
          >
            Mobilnummer {{ usage.number }}
          </VdText>

          <VdMeter
            v-if="usedGb !== null"
            label="Brukt denne måneden"
            :value="usedGb"
            :max="includedGb"
            :value-text="usageText"
          />
          <VdText
            v-else
            as="p"
          >
            Forbruket er ikke tilgjengelig akkurat nå.
          </VdText>

          <VdAlert
            v-if="isFull"
            tone="danger"
            title="Dataen er brukt opp"
          >
            Hastigheten er satt ned resten av måneden. Kjøp ekstra data for å få full hastighet igjen.
          </VdAlert>
          <VdAlert
            v-else-if="isNearlyFull"
            tone="warning"
            title="Du har snart brukt opp dataen"
          >
            Når all dataen er brukt, settes hastigheten ned resten av måneden.
          </VdAlert>
        </VdStack>
      </VdCard>

      <DataforbrukKjopEkstraData :scenario="scenario" />
    </VdStack>
  </div>
</template>

<style scoped>
.dataforbruk {
  max-inline-size: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-l) var(--vd-space-m);
}
</style>
