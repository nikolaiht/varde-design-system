<script setup lang="ts">
import { VdAlert, VdButton, VdDialog, VdStack, VdText } from '@varde/vue'
import { ref } from 'vue'
import { buyExtraData } from '~/data/dataforbruk'

const props = defineProps<{ scenario: string }>()

const open = ref(false)
const buying = ref(false)
const bought = ref(false)
const failure = ref('')

async function confirm(): Promise<void> {
  open.value = false
  bought.value = false
  failure.value = ''
  buying.value = true
  try {
    const result = await buyExtraData(props.scenario)
    if (result.ok) {
      bought.value = true
    }
    else {
      failure.value = result.message
    }
  }
  finally {
    buying.value = false
  }
}
</script>

<template>
  <VdStack
    gap="m"
    align="start"
  >
    <VdButton
      variant="primary"
      :loading="buying"
      loading-label="Kjøper ekstra data"
      @click="open = true"
    >
      Kjøp ekstra data
    </VdButton>
    <VdAlert
      class="resultat"
      tone="success"
      announce="polite"
      :open="bought"
    >
      5 GB ekstra data er lagt til.
    </VdAlert>
    <VdAlert
      class="resultat"
      tone="danger"
      announce="assertive"
      :open="failure !== ''"
    >
      {{ failure }}
    </VdAlert>
    <VdDialog
      v-model:open="open"
      title="Kjøpe 5 GB ekstra data?"
      size="s"
    >
      <VdText>Det koster 99 kr, som kommer på neste faktura. Du kan bruke dataen med en gang.</VdText>
      <template #actions>
        <VdButton
          autofocus
          @click="open = false"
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

<style scoped>
.resultat {
  align-self: stretch;
}
</style>
