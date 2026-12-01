<script setup lang="ts">
import { VdRadioGroup } from '@varde/vue'
import { ref } from 'vue'

const destination = ref<string>()

const options = [
  { value: 'norden', label: 'Norden', description: '59 kr' },
  { value: 'europa', label: 'Europa', description: '119 kr' },
  { value: 'verden', label: 'Resten av verden', description: '279 kr' },
]
</script>

<template>
  <VdRadioGroup
    v-model="destination"
    legend="Hvor skal du reise?"
    description="Prisen gjelder samtaler og data i sju dager."
    :options="options"
    name="reisemal"
    required
  />
</template>
