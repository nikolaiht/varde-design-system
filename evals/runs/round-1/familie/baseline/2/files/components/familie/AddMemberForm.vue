<script setup lang="ts">
import { nextTick, onMounted, ref, useId } from 'vue'
import type { NewMember } from '~/data/familie'

defineProps<{
  /** The member is being added: the button that adds shows that it is busy. */
  saving?: boolean
}>()

const emit = defineEmits<{
  submit: [member: NewMember]
  cancel: []
}>()

const headingId = useId()

const name = ref('')
const number = ref('')
const nameError = ref<string | undefined>()
const numberError = ref<string | undefined>()

const nameField = ref<{ focus: () => void } | null>(null)
const numberField = ref<{ focus: () => void } | null>(null)

onMounted(() => {
  nameField.value?.focus()
})

async function onSubmit() {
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
    await nextTick()
    if (nameError.value) {
      nameField.value?.focus()
    } else {
      numberField.value?.focus()
    }
    return
  }

  emit('submit', { name: trimmedName, number: digits })
}
</script>

<template>
  <VdCard>
    <form
      novalidate
      :aria-labelledby="headingId"
      @submit.prevent="onSubmit"
    >
      <VdStack gap="l">
        <VdHeading
          :id="headingId"
          :level="2"
          size="xl"
        >
          Legg til medlem
        </VdHeading>
        <VdTextField
          ref="nameField"
          v-model="name"
          label="Navn"
          autocomplete="off"
          :error="nameError"
        />
        <VdTextField
          ref="numberField"
          v-model="number"
          label="Mobilnummer"
          description="Åtte sifre"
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
