<script setup lang="ts">
import { buyExtraData, getDataUsage } from '~/data/dataforbruk'

const scenario = useScenario()

const { data: usage } = await useAsyncData(`dataforbruk-${scenario}`, () =>
  getDataUsage(scenario),
)

const buyButton = useTemplateRef<{ focus: () => void }>('buyButton')

const confirmOpen = ref(false)
const buying = ref(false)

type PurchaseResult = { tone: 'success' | 'danger'; message: string }
const result = ref<PurchaseResult | null>(null)

function openConfirm() {
  confirmOpen.value = true
}

async function returnFocusToButton() {
  await nextTick()
  buyButton.value?.focus()
}

function cancel() {
  confirmOpen.value = false
  void returnFocusToButton()
}

async function showResult(next: PurchaseResult) {
  // Empty the live region first, so the same message is announced again on a second purchase.
  result.value = null
  await nextTick()
  result.value = next
}

async function confirm() {
  confirmOpen.value = false
  void returnFocusToButton()
  buying.value = true
  try {
    const response = await buyExtraData(scenario)
    await showResult(
      response.ok
        ? { tone: 'success', message: '5 GB ekstra data er lagt til.' }
        : { tone: 'danger', message: response.message },
    )
  }
  catch {
    await showResult({
      tone: 'danger',
      message: 'Vi fikk ikke kjøpt ekstra data. Prøv igjen senere.',
    })
  }
  finally {
    buying.value = false
  }
}
</script>

<template>
  <div class="dataforbruk">
    <VdStack gap="l">
      <VdHeading :level="1">
        Dataforbruk
      </VdHeading>

      <DataforbrukUsageSummary
        v-if="usage"
        :usage="usage"
      />
      <VdText
        v-else
        as="p"
      >
        Forbruket er ikke tilgjengelig akkurat nå.
      </VdText>

      <VdAlert
        tone="success"
        announce="polite"
        :open="result?.tone === 'success'"
      >
        {{ result?.tone === 'success' ? result.message : '' }}
      </VdAlert>
      <VdAlert
        tone="danger"
        announce="polite"
        :open="result?.tone === 'danger'"
      >
        {{ result?.tone === 'danger' ? result.message : '' }}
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
    </VdStack>

    <VdDialog
      v-if="confirmOpen"
      v-model:open="confirmOpen"
      title="Kjøpe 5 GB ekstra data?"
      size="s"
      @close="returnFocusToButton"
    >
      <VdText as="p">
        Det koster 99 kr, som kommer på neste faktura. Du kan bruke dataen med en gang.
      </VdText>
      <template #actions>
        <VdButton
          autofocus
          @click="cancel"
        >
          Avbryt
        </VdButton>
        <VdButton
          variant="primary"
          @click="confirm"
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
