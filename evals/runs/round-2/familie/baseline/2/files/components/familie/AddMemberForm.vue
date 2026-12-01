<script setup lang="ts">
import { nextTick, onMounted, ref } from 'vue'
import type { NewMember } from '~/data/familie'

defineProps<{
  /** The member is being added. */
  saving?: boolean
}>()

const emit = defineEmits<{
  save: [member: NewMember]
  cancel: []
}>()

const name = ref('')
const number = ref('')
const nameError = ref<string | undefined>()
const numberError = ref<string | undefined>()

const nameField = ref<{ focus: () => void } | null>(null)
const numberField = ref<{ focus: () => void } | null>(null)

onMounted(() => {
  nameField.value?.focus()
})

async function submit() {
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

  if (nameError.value || numberError.value) {
    // Let the fields be marked invalid before focus lands, so the error is read with the field.
    await nextTick()
    if (nameError.value) nameField.value?.focus()
    else numberField.value?.focus()
    return
  }

  emit('save', { name: trimmedName, number: digits })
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
      <VdStack gap="l">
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
          gap="m"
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
            variant="secondary"
            @click="emit('cancel')"
          >
            Avbryt
          </VdButton>
        </VdStack>
      </VdStack>
    </form>
  </VdCard>
</template>
