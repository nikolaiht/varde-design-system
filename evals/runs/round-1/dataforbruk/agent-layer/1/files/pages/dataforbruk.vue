<script setup lang="ts">
import { VdAlert, VdCard, VdHeading, VdMeter, VdStack, VdText } from '@varde/vue'
import { computed } from 'vue'
import KjopEkstraData from '~/components/dataforbruk/KjopEkstraData.vue'
import { getDataUsage } from '~/data/dataforbruk'

const scenario = useScenario()

const { data: usage, status } = await useAsyncData(
  `dataforbruk-${scenario}`,
  () => getDataUsage(scenario),
)

const gb = new Intl.NumberFormat('nb-NO', { maximumFractionDigits: 1 })

const usedGb = computed(() => usage.value?.usedGb ?? null)
const includedGb = computed(() => usage.value?.includedGb ?? 0)
const known = computed(() => usedGb.value !== null && includedGb.value > 0)

const usageText = computed(() =>
  known.value ? `${gb.format(usedGb.value as number)} GB av ${gb.format(includedGb.value)} GB` : '',
)

const share = computed(() => (known.value ? (usedGb.value as number) / includedGb.value : 0))
const usedUp = computed(() => known.value && share.value >= 1)
const nearlyUsedUp = computed(() => known.value && share.value >= 0.8 && share.value < 1)
</script>

<template>
  <div class="side">
    <VdStack gap="l">
      <VdHeading :level="1">
        Dataforbruk
      </VdHeading>

      <VdText v-if="status === 'pending'">
        Henter forbruket …
      </VdText>

      <VdCard
        v-else
        as="section"
        :heading="usage ? usage.subscription : 'Abonnementet ditt'"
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
            v-if="known"
            label="Brukt denne måneden"
            :value="usedGb as number"
            :max="includedGb"
            :value-text="usageText"
          />
          <VdText v-else>
            Forbruket er ikke tilgjengelig akkurat nå.
          </VdText>

          <VdAlert
            v-if="nearlyUsedUp"
            tone="warning"
            title="Du har snart brukt opp dataen"
          >
            Når all dataen er brukt, settes hastigheten ned resten av måneden.
          </VdAlert>
          <VdAlert
            v-if="usedUp"
            tone="danger"
            tone-label="Viktig"
            title="Dataen er brukt opp"
          >
            Hastigheten er satt ned resten av måneden. Kjøp ekstra data for å få full hastighet igjen.
          </VdAlert>
        </VdStack>
        <template #footer>
          <KjopEkstraData :scenario="scenario" />
        </template>
      </VdCard>
    </VdStack>
  </div>
</template>

<style scoped>
.side {
  max-inline-size: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-l) var(--vd-space-m);
}
</style>
