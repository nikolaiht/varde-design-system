<script setup lang="ts">
import { VdRadioGroup } from '@varde/vue'
import { ref } from 'vue'

const newsletter = ref('maned')

const options = [
  { value: 'uke', label: 'Hver uke' },
  { value: 'maned', label: 'Hver måned' },
  { value: 'aldri', label: 'Aldri' },
]
</script>

<template>
  <VdRadioGroup
    v-model="newsletter"
    legend="Hvor ofte skal vi sende nyhetsbrevet?"
    :options="options"
    direction="horizontal"
    name="nyhetsbrev"
  />
</template>
