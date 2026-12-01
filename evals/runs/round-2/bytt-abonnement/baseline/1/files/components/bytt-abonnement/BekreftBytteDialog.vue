<script setup lang="ts">
import type { Plan } from '~/data/bytt-abonnement'

defineProps<{
  /** Abonnementet kunden vil bytte til. */
  plan: Plan
  /** Dagen byttet gjelder fra, ferdig formatert. */
  validFrom: string
}>()

const open = defineModel<boolean>('open', { default: false })

const emit = defineEmits<{
  /** Kunden har bekreftet byttet. */
  confirm: []
  /** Spørsmålet er lukket, uansett hvordan. */
  close: []
}>()

function cancel() {
  open.value = false
}

function confirm() {
  emit('confirm')
  open.value = false
}
</script>

<template>
  <VdDialog
    v-model:open="open"
    :title="`Bytte til ${plan.name}?`"
    size="s"
    @close="emit('close')"
  >
    <VdStack gap="s">
      <VdText>{{ plan.name }} koster {{ plan.pricePerMonth }} kr/md.</VdText>
      <VdText>Byttet gjelder fra {{ validFrom }}.</VdText>
    </VdStack>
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
        Bytt
      </VdButton>
    </template>
  </VdDialog>
</template>
