<script setup lang="ts">
import { nextTick, onMounted, ref, useTemplateRef } from 'vue'
import type { NewMember } from '~/data/familie'

const props = defineProps<{
  /** The member is being saved. */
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

function validateName(value: string): string | undefined {
  return value.trim() === '' ? 'Skriv inn navnet' : undefined
}

function validateNumber(digits: string): string | undefined {
  if (digits === '') return 'Skriv inn mobilnummeret'
  if (!/^\d{8}$/.test(digits)) return 'Mobilnummeret skal ha åtte sifre'
  return undefined
}

async function onSubmit() {
  if (props.saving) return
  const digits = number.value.replace(/\s+/g, '')
  nameError.value = validateName(name.value)
  numberError.value = validateNumber(digits)

  if (nameError.value || numberError.value) {
    await nextTick()
    if (nameError.value) nameField.value?.focus()
    else numberField.value?.focus()
    return
  }

  emit('submit', { name: name.value.trim(), number: digits })
}

defineExpose({
  focus: () => nameField.value?.focus(),
})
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
          name="mobilnummer"
          type="tel"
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
