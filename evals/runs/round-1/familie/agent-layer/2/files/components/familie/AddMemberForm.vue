<script setup lang="ts">
import { VdButton, VdCard, VdStack, VdTextField } from '@varde/vue'
import { onMounted, ref, useTemplateRef } from 'vue'
import type { NewMember } from '~/data/familie'

defineProps<{ saving?: boolean }>()

const emit = defineEmits<{
  submit: [member: NewMember]
  cancel: []
}>()

const name = ref('')
const number = ref('')
const nameError = ref<string | undefined>()
const numberError = ref<string | undefined>()

const nameField = useTemplateRef<InstanceType<typeof VdTextField>>('nameField')
const numberField = useTemplateRef<InstanceType<typeof VdTextField>>('numberField')

onMounted(() => {
  nameField.value?.focus()
})

function submit(): void {
  const trimmedName = name.value.trim()
  const digits = number.value.replace(/\s/g, '')

  nameError.value = trimmedName === '' ? 'Skriv inn navnet' : undefined
  if (digits === '') {
    numberError.value = 'Skriv inn mobilnummeret'
  } else if (!/^\d{8}$/.test(digits)) {
    numberError.value = 'Mobilnummeret skal ha åtte sifre'
  } else {
    numberError.value = undefined
  }

  if (nameError.value) {
    nameField.value?.focus()
    return
  }
  if (numberError.value) {
    numberField.value?.focus()
    return
  }

  emit('submit', { name: trimmedName, number: digits })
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
      @submit.prevent="submit"
    >
      <VdStack gap="l">
        <VdTextField
          ref="nameField"
          v-model="name"
          label="Navn"
          name="name"
          autocomplete="off"
          :error="nameError"
        />
        <VdTextField
          ref="numberField"
          v-model="number"
          label="Mobilnummer"
          description="Åtte sifre"
          type="tel"
          inputmode="numeric"
          name="number"
          autocomplete="off"
          :error="numberError"
        />
        <VdStack
          direction="horizontal"
          gap="m"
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
