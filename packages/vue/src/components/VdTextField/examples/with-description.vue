<script setup lang="ts">
import { VdTextField } from '@varde/vue'
import { ref } from 'vue'

const email = ref('')
</script>

<template>
  <VdTextField
    v-model="email"
    label="E-post"
    description="Nyhetsbrevet kommer hit en gang i måneden."
    type="email"
    name="email"
    autocomplete="email"
  />
</template>
