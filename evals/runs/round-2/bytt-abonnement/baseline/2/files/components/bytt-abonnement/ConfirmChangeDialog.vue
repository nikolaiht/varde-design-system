<script setup lang="ts">
import type { Plan } from '~/data/bytt-abonnement'

// Shown with `v-if` by the page while the question is asked, so the question is not in the page
// before the customer has gone on.
defineProps<{
  plan: Plan
  validFrom: string
}>()

const emit = defineEmits<{
  cancel: []
  confirm: []
}>()

// The question is answered once. The dialog can also be closed by its close button or by Escape,
// which is a cancel. The native close event can come after an answer, and is then ignored.
let answered = false

function answer(choice: 'cancel' | 'confirm') {
  if (answered) return
  answered = true
  if (choice === 'cancel') emit('cancel')
  else emit('confirm')
}
</script>

<template>
  <VdDialog
    :open="true"
    :title="`Bytte til ${plan.name}?`"
    size="s"
    @close="answer('cancel')"
  >
    <VdStack gap="s">
      <VdText>{{ plan.name }} koster {{ plan.pricePerMonth }} kr/md.</VdText>
      <VdText>Byttet gjelder fra {{ validFrom }}.</VdText>
    </VdStack>
    <template #actions>
      <VdButton
        variant="secondary"
        autofocus
        @click="answer('cancel')"
      >
        Avbryt
      </VdButton>
      <VdButton
        variant="primary"
        @click="answer('confirm')"
      >
        Bytt
      </VdButton>
    </template>
  </VdDialog>
</template>
