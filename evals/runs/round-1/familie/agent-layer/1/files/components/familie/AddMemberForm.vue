<script setup lang="ts">
import { VdButton, VdCard, VdStack, VdTextField } from '@varde/vue'
import { onMounted, ref, useTemplateRef } from 'vue'
import type { NewMember } from '~/data/familie'

defineProps<{ saving?: boolean }>()

const emit = defineEmits<{
  add: [member: NewMember]
  cancel: []
}>()

const name = ref('')
const number = ref('')
const nameError = ref('')
const numberError = ref('')

const nameField = useTemplateRef<InstanceType<typeof VdTextField>>('nameField')
const numberField = useTemplateRef<InstanceType<typeof VdTextField>>('numberField')

onMounted(() => {
  nameField.value?.focus()
})

function submit(): void {
  const trimmedName = name.value.trim()
  const digits = number.value.replace(/\s/g, '')

  nameError.value = trimmedName === '' ? 'Skriv inn navnet' : ''
  if (digits === '') numberError.value = 'Skriv inn mobilnummeret'
  else if (!/^\d{8}$/.test(digits)) numberError.value = 'Mobilnummeret skal ha åtte sifre'
  else numberError.value = ''

  if (nameError.value) {
    nameField.value?.focus()
    return
  }
  if (numberError.value) {
    numberField.value?.focus()
    return
  }
  emit('add', { name: trimmedName, number: digits })
}
</script>

<template>
  <VdCard
    as="section"
    heading="Legg til medlem"
    :heading-level="2"
  >
    <form
      novalidate
      aria-label="Legg til medlem"
      @submit.prevent="submit"
    >
      <VdStack gap="m">
        <VdTextField
          ref="nameField"
          v-model="name"
          label="Navn"
          name="name"
          autocomplete="off"
          :error="nameError || undefined"
        />
        <VdTextField
          ref="numberField"
          v-model="number"
          label="Mobilnummer"
          description="Åtte sifre"
          type="tel"
          name="number"
          inputmode="numeric"
          autocomplete="off"
          :error="numberError || undefined"
        />
        <VdStack
          direction="horizontal"
          gap="s"
          wrap
        >
          <VdButton
            type="submit"
            variant="primary"
            :loading="saving"
            loading-label="Legger til"
          >
            Legg til
          </VdButton>
          <VdButton
            variant="ghost"
            @click="emit('cancel')"
          >
            Avbryt
          </VdButton>
        </VdStack>
      </VdStack>
    </form>
  </VdCard>
</template>
