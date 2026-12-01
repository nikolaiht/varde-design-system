<script setup lang="ts">
import { VdAlert, VdButton, VdCard, VdDialog, VdHeading, VdMeter, VdStack, VdText } from '@varde/vue'
import { computed, nextTick, ref } from 'vue'
import { buyExtraData, getDataUsage } from '~/data/dataforbruk'

const scenario = useScenario()
const usage = await getDataUsage(scenario)

const gbFormat = new Intl.NumberFormat('nb-NO', { maximumFractionDigits: 2 })

const usedGb = computed(() => usage.usedGb)
const usageText = computed(() =>
  usedGb.value === null
    ? null
    : `${gbFormat.format(usedGb.value)} GB av ${gbFormat.format(usage.includedGb)} GB`,
)
const share = computed(() => (usedGb.value === null ? null : usedGb.value / usage.includedGb))
const isFull = computed(() => share.value !== null && share.value >= 1)
const isNearlyFull = computed(() => share.value !== null && share.value >= 0.8 && share.value < 1)

const confirmOpen = ref(false)
const buying = ref(false)
const purchaseDone = ref(false)
const purchaseError = ref<string | null>(null)

async function confirmPurchase(): Promise<void> {
  confirmOpen.value = false
  purchaseDone.value = false
  purchaseError.value = null
  buying.value = true
  await nextTick()
  try {
    const result = await buyExtraData(scenario)
    if (result.ok) {
      purchaseDone.value = true
    } else {
      purchaseError.value = result.message
    }
  } finally {
    buying.value = false
  }
}
</script>

<template>
  <div class="dataforbruk">
    <VdStack gap="xl">
      <VdHeading :level="1">
        Dataforbruk
      </VdHeading>

      <VdCard
        as="section"
        :heading="usage.subscription"
        :heading-level="2"
      >
        <VdStack gap="m">
          <VdText tone="subtle">
            Mobilnummer {{ usage.number }}
          </VdText>

          <VdMeter
            v-if="usedGb !== null && usageText !== null"
            label="Brukt denne måneden"
            :value="usedGb"
            :max="usage.includedGb"
            :value-text="usageText"
          />
          <VdText v-else>
            Forbruket er ikke tilgjengelig akkurat nå.
          </VdText>

          <VdAlert
            v-if="isNearlyFull"
            tone="warning"
            title="Du har snart brukt opp dataen"
          >
            Når all dataen er brukt, settes hastigheten ned resten av måneden.
          </VdAlert>

          <VdAlert
            v-if="isFull"
            tone="danger"
            tone-label="Viktig"
            title="Dataen er brukt opp"
          >
            Hastigheten er satt ned resten av måneden. Kjøp ekstra data for å få full hastighet igjen.
          </VdAlert>
        </VdStack>

        <template #footer>
          <VdStack
            gap="m"
            align="start"
          >
            <VdButton
              variant="primary"
              :loading="buying"
              loading-label="Kjøper ekstra data"
              @click="confirmOpen = true"
            >
              Kjøp ekstra data
            </VdButton>

            <VdAlert
              tone="success"
              announce="polite"
              :open="purchaseDone"
            >
              5 GB ekstra data er lagt til.
            </VdAlert>

            <VdAlert
              tone="danger"
              announce="assertive"
              :open="purchaseError !== null"
            >
              {{ purchaseError }}
            </VdAlert>
          </VdStack>
        </template>
      </VdCard>
    </VdStack>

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
  </div>
</template>

<style scoped>
.dataforbruk {
  max-inline-size: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-l) var(--vd-space-m);
}
</style>
