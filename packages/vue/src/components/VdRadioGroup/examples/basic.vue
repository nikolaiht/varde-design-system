<script setup lang="ts">
import { VdRadioGroup } from '@varde/vue'
import { ref } from 'vue'

const contact = ref('sms')

const options = [
  { value: 'sms', label: 'SMS' },
  { value: 'epost', label: 'E-post' },
  { value: 'brev', label: 'Brev' },
]
</script>

<template>
  <VdRadioGroup
    v-model="contact"
    legend="Hvordan skal vi kontakte deg?"
    :options="options"
    name="kontakt"
  />
</template>
