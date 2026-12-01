<script setup lang="ts">
import { buyExtraData } from '~/data/dataforbruk'

const props = defineProps<{
  scenario: string
}>()

const buyButton = useTemplateRef('buyButton')
const confirmOpen = ref(false)
const buying = ref(false)
const result = ref<{ ok: true } | { ok: false; message: string } | null>(null)

function openConfirm() {
  result.value = null
  confirmOpen.value = true
}

function returnFocus() {
  nextTick(() => buyButton.value?.focus())
}

function cancel() {
  confirmOpen.value = false
  returnFocus()
}

/** The dialog was closed by Escape or its close button: the same as cancelling. */
function onDialogClose() {
  if (!buying.value) returnFocus()
}

async function confirm() {
  buying.value = true
  confirmOpen.value = false
  returnFocus()
  try {
    result.value = await buyExtraData(props.scenario)
  } catch {
    result.value = { ok: false, message: 'Kjøpet gikk ikke. Prøv igjen senere.' }
  } finally {
    buying.value = false
  }
}
</script>

<template>
  <VdStack gap="m">
    <VdAlert
      tone="success"
      announce="polite"
      :open="result?.ok === true"
    >
      5 GB ekstra data er lagt til.
    </VdAlert>
    <VdAlert
      tone="danger"
      announce="polite"
      :open="result !== null && !result.ok"
    >
      {{ result && !result.ok ? result.message : '' }}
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
    <VdDialog
      v-if="confirmOpen"
      v-model:open="confirmOpen"
      title="Kjøpe 5 GB ekstra data?"
      size="s"
      @close="onDialogClose"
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
  </VdStack>
</template>
