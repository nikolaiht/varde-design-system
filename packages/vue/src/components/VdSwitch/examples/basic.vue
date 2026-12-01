<script setup lang="ts">
import { VdSwitch } from '@varde/vue'
import { ref } from 'vue'

const abroad = ref(false)
</script>

<template>
  <VdSwitch
    v-model="abroad"
    label="Bruk i utlandet"
    name="utland"
  />
</template>
