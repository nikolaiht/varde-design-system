<script setup lang="ts">
import { getDataUsage } from '~/data/dataforbruk'

const scenario = useScenario()

const { data: usage } = await useAsyncData(`dataforbruk-${scenario}`, () => getDataUsage(scenario))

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
        :heading="usage.subscription"
        :heading-level="2"
      >
        <VdStack gap="l">
          <VdText tone="subtle">
            Mobilnummer {{ usage.number }}
          </VdText>

          <DataforbrukUsage
            :included-gb="usage.includedGb"
            :used-gb="usage.usedGb"
          />

          <DataforbrukBuyExtraData :scenario="scenario" />
        </VdStack>
      </VdCard>
    </VdStack>
  </div>
</template>

<style scoped>
.dataforbruk {
  max-inline-size: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-xl) var(--vd-space-m);
}
</style>
