<script setup lang="ts">
import { VdTextField } from '@varde/vue'
import { ref } from 'vue'

const code = ref('')
</script>

<template>
  <VdTextField
    v-model="code"
    label="Engangskode fra SMS"
    required
    name="one-time-code"
    autocomplete="one-time-code"
    inputmode="numeric"
    maxlength="6"
  />
</template>
