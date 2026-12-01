<script setup lang="ts">
import { VdTextField } from '@varde/vue'
import { ref } from 'vue'

const forwardTo = ref('')
</script>

<template>
  <VdTextField
    v-model="forwardTo"
    label="Nummeret anropene skal sendes til"
    description="Du kan fylle ut feltet når du har slått på viderekobling."
    type="tel"
    disabled
  />
</template>
