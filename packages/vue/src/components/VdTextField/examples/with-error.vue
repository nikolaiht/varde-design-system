<script setup lang="ts">
import { VdTextField } from '@varde/vue'
import { ref } from 'vue'

const email = ref('kari@example')
</script>

<template>
  <VdTextField
    v-model="email"
    label="E-post"
    description="Nyhetsbrevet kommer hit en gang i måneden."
    error="Skriv hele adressen, med .no eller .com til slutt."
    type="email"
    name="email"
    autocomplete="email"
    required
  />
</template>
