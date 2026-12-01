<script setup lang="ts">
import { onMounted, ref, useTemplateRef } from 'vue'
import type { NewMember } from '~/data/familie'

defineProps<{
  /** The member is being added. */
  saving?: boolean
}>()

const emit = defineEmits<{
  submit: [member: NewMember]
  cancel: []
}>()

const name = ref('')
const number = ref('')
const nameError = ref<string | undefined>()
const numberError = ref<string | undefined>()

const nameField = useTemplateRef<{ focus: () => void }>('nameField')
const numberField = useTemplateRef<{ focus: () => void }>('numberField')

onMounted(() => {
  nameField.value?.focus()
})

function onSubmit() {
  const trimmedName = name.value.trim()
  const digits = number.value.replace(/\s+/g, '')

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
      @submit.prevent="onSubmit"
    >
      <VdStack gap="m">
        <VdTextField
          ref="nameField"
          v-model="name"
          label="Navn"
          name="navn"
          autocomplete="off"
          :error="nameError"
        />
        <VdTextField
          ref="numberField"
          v-model="number"
          label="Mobilnummer"
          description="Åtte sifre"
          type="tel"
          name="mobilnummer"
          autocomplete="off"
          :error="numberError"
        />
        <VdStack
          direction="horizontal"
          gap="s"
          wrap
        >
          <VdButton
            variant="primary"
            type="submit"
            :loading="saving"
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
