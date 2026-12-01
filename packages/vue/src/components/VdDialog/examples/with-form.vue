<script setup lang="ts">
import { VdButton, VdDialog, VdStack, VdTextField } from '@varde/vue'
import { ref, useId } from 'vue'

const open = ref(false)
const givenName = ref('')
const familyName = ref('')
const formId = useId()
</script>

<template>
  <VdButton @click="open = true">
    Endre visningsnavn
  </VdButton>
  <VdDialog
    v-model:open="open"
    title="Endre visningsnavn"
  >
    <!--
      The save button is outside the form, in the actions, and names the form it submits. Focus
      starts in the first field: in a dialog with a form, that is where the user begins.
    -->
    <form
      :id="formId"
      @submit.prevent="open = false"
    >
      <VdStack gap="m">
        <VdTextField
          v-model="givenName"
          label="Fornavn"
          name="given-name"
          autocomplete="given-name"
          autofocus
        />
        <VdTextField
          v-model="familyName"
          label="Etternavn"
          name="family-name"
          autocomplete="family-name"
        />
      </VdStack>
    </form>
    <template #actions>
      <VdButton @click="open = false">
        Avbryt
      </VdButton>
      <VdButton
        variant="primary"
        type="submit"
        :form="formId"
      >
        Lagre
      </VdButton>
    </template>
  </VdDialog>
</template>
