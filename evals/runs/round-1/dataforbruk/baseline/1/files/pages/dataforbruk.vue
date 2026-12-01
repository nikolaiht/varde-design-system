<script setup lang="ts">
import { buyExtraData, getDataUsage } from '~/data/dataforbruk'

const scenario = useScenario()

const { data: usage } = await useAsyncData(`dataforbruk-${scenario}`, () => getDataUsage(scenario))

const gbFormat = new Intl.NumberFormat('nb-NO', { maximumFractionDigits: 2 })

function formatGb(value: number): string {
  return `${gbFormat.format(value)} GB`
}

const usedGb = computed(() => usage.value?.usedGb ?? null)
const includedGb = computed(() => usage.value?.includedGb ?? 0)

const usageText = computed(() =>
  usedGb.value === null ? '' : `${formatGb(usedGb.value)} av ${formatGb(includedGb.value)}`,
)

const usedShare = computed(() =>
  usedGb.value === null || includedGb.value <= 0 ? null : usedGb.value / includedGb.value,
)
const isFull = computed(() => usedShare.value !== null && usedShare.value >= 1)
const isNearlyFull = computed(() => usedShare.value !== null && usedShare.value >= 0.8 && !isFull.value)

// Bekreftelse og kjøp
const buyButton = ref<{ focus: () => void } | null>(null)
const confirmOpen = ref(false)
const buying = ref(false)
const result = ref<{ ok: true } | { ok: false; message: string } | null>(null)

function openConfirm() {
  result.value = null
  confirmOpen.value = true
}

async function closeConfirm() {
  confirmOpen.value = false
  await nextTick()
  buyButton.value?.focus()
}

function onOpenChange(open: boolean) {
  if (!open) void closeConfirm()
}

async function confirmPurchase() {
  buying.value = true
  await closeConfirm()
  try {
    result.value = await buyExtraData(scenario)
  }
  catch {
    result.value = { ok: false, message: 'Kjøpet gikk ikke. Prøv igjen senere.' }
  }
  finally {
    buying.value = false
  }
}

const errorMessage = computed(() => (result.value && !result.value.ok ? result.value.message : ''))
</script>

<template>
  <VdStack
    gap="l"
    class="dataforbruk"
  >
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
      </VdStack>
    </VdCard>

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
      title="Dataen er brukt opp"
    >
      Hastigheten er satt ned resten av måneden. Kjøp ekstra data for å få full hastighet igjen.
    </VdAlert>

    <div>
      <VdButton
        ref="buyButton"
        variant="primary"
        :loading="buying"
        loading-label="Kjøper ekstra data"
        @click="openConfirm"
      >
        Kjøp ekstra data
      </VdButton>
    </div>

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
      :open="errorMessage !== ''"
    >
      {{ errorMessage }}
    </VdAlert>

    <VdDialog
      v-if="confirmOpen"
      :open="confirmOpen"
      title="Kjøpe 5 GB ekstra data?"
      size="s"
      @update:open="onOpenChange"
    >
      <VdText as="p">
        Det koster 99 kr, som kommer på neste faktura. Du kan bruke dataen med en gang.
      </VdText>
      <template #actions>
        <VdButton
          autofocus
          @click="closeConfirm"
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

<style scoped>
.dataforbruk {
  max-inline-size: var(--vd-size-content-max);
  margin-inline: auto;
  padding: var(--vd-space-l) var(--vd-space-m);
}
</style>
