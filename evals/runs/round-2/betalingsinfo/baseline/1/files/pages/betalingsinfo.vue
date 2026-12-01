<script setup lang="ts">
import { getPaymentInfo } from '~/data/betalingsinfo'

useHead({ title: 'Betalingsinformasjon – Varde Min side' })

const scenario = useScenario()
const initial = await getPaymentInfo(scenario)
</script>

<template>
  <div class="betalingsinfo">
    <VdStack gap="xl">
      <VdHeading :level="1">
        Betalingsinformasjon
      </VdHeading>
      <BetalingsinfoPaymentInfoForm
        :initial="initial"
        :scenario="scenario"
      />
    </VdStack>
  </div>
</template>

<style scoped>
.betalingsinfo {
  max-inline-size: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-xl) var(--vd-space-m);
}
</style>
