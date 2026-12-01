<script setup lang="ts">
import { nextTick, ref, useTemplateRef } from 'vue'
import { buyExtraData } from '~/data/dataforbruk'

const props = defineProps<{
  scenario: string
}>()

type Result = { ok: true } | { ok: false; message: string }

const buyButton = useTemplateRef('buyButton')
const confirming = ref(false)
const buying = ref(false)
const result = ref<Result | null>(null)

function askToConfirm(): void {
  confirming.value = true
}

/** Closes the question without buying and gives focus back to the button that opened it. */
async function cancel(): Promise<void> {
  confirming.value = false
  await nextTick()
  buyButton.value?.focus()
}

/** The dialog was closed with Escape or its close button. */
function onDialogClose(): void {
  if (!buying.value) {
    void cancel()
  }
}

async function confirm(): Promise<void> {
  buying.value = true
  confirming.value = false
  // Empty the live region first, so a new message is read out even if it is the same as before.
  result.value = null
  await nextTick()
  buyButton.value?.focus()
  try {
    result.value = await buyExtraData(props.scenario)
  }
  catch {
    result.value = { ok: false, message: 'Vi kunne ikke kjøpe ekstra data. Prøv igjen senere.' }
  }
  finally {
    buying.value = false
  }
}
</script>

<template>
  <VdStack gap="m">
    <VdStack align="start">
      <VdButton
        ref="buyButton"
        variant="primary"
        :loading="buying"
        loading-label="Kjøper ekstra data"
        @click="askToConfirm"
      >
        Kjøp ekstra data
      </VdButton>
    </VdStack>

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
      :open="result?.ok === false"
    >
      {{ result && !result.ok ? result.message : '' }}
    </VdAlert>

    <VdDialog
      v-if="confirming"
      v-model:open="confirming"
      title="Kjøpe 5 GB ekstra data?"
      size="s"
      @close="onDialogClose"
    >
      <VdText>Det koster 99 kr, som kommer på neste faktura. Du kan bruke dataen med en gang.</VdText>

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
