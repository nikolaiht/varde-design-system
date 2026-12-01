<script setup lang="ts">
import { VdButton, VdCard, VdStack, VdTextField } from '@varde/vue'
import { onMounted, ref, useTemplateRef } from 'vue'

defineProps<{
  /** The member is being added. */
  saving?: boolean
}>()

const emit = defineEmits<{
  /** Both fields are valid. `number` is the eight digits with no spaces. */
  submit: [member: { name: string; number: string }]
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
          inputmode="numeric"
          :error="numberError"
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
