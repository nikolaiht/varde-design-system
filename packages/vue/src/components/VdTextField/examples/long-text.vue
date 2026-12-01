<script setup lang="ts">
import { VdTextField } from '@varde/vue'
import { ref } from 'vue'

const reference = ref('skademeldingsbekreftelse-2026-11-29-0001')
</script>

<template>
  <VdTextField
    v-model="reference"
    label="Saksnummeret som står øverst i skademeldingsbekreftelsen du fikk tilsendt på e-post da du meldte skaden"
    description="Du finner saksnummeret i skademeldingsbekreftelsen, rett under navnet på forsikringen du har på mobilen."
    error="Vi finner ingen skademeldingsbekreftelse med dette saksnummeret. Kontroller at du har skrevet alle tegnene riktig."
    name="reference"
    required
  />
</template>
