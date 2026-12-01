<script setup lang="ts">
import { VdAlert, VdButton, VdCard, VdDialog, VdHeading, VdStack, VdText } from '@varde/vue'
import { ref } from 'vue'
import DataUsageSummary from '~/components/dataforbruk/DataUsageSummary.vue'
import { buyExtraData, getDataUsage } from '~/data/dataforbruk'

const scenario = useScenario()

const { data: usage } = await useAsyncData(`dataforbruk-${scenario}`, () => getDataUsage(scenario))

const confirmOpen = ref(false)
const buying = ref(false)
const result = ref<{ ok: true } | { ok: false; message: string } | null>(null)

function openConfirm(): void {
  result.value = null
  confirmOpen.value = true
}

async function confirmPurchase(): Promise<void> {
  confirmOpen.value = false
  buying.value = true
  try {
    result.value = await buyExtraData(scenario)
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
      v-if="usage"
      as="section"
      :heading="usage.subscription"
      :heading-level="2"
    >
      <VdStack gap="m">
        <VdText tone="subtle">
          Mobilnummer {{ usage.number }}
        </VdText>
        <DataUsageSummary :usage="usage" />
      </VdStack>
      <template #footer>
        <VdButton
          variant="primary"
          :loading="buying"
          loading-label="Kjøper ekstra data"
          @click="openConfirm"
        >
          Kjøp ekstra data
        </VdButton>
      </template>
    </VdCard>

    <VdAlert
      tone="success"
      announce="polite"
      :open="result?.ok === true"
    >
      5 GB ekstra data er lagt til.
    </VdAlert>
    <VdAlert
      tone="danger"
      announce="assertive"
      :open="result?.ok === false"
    >
      {{ result && !result.ok ? result.message : '' }}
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
          @click="confirmPurchase"
        >
          Kjøp
        </VdButton>
      </template>
    </VdDialog>
  </VdStack>
</template>
