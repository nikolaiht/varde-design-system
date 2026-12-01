<script setup lang="ts">
import { VdTextField } from '@varde/vue'
import { ref } from 'vue'

const displayName = ref('')
</script>

<template>
  <VdTextField
    v-model="displayName"
    label="Visningsnavn"
    name="nickname"
    autocomplete="nickname"
  />
</template>
