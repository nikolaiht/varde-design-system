<script setup lang="ts">
import { VdSwitch } from '@varde/vue'
import { ref } from 'vue'

const dataOutsideEurope = ref(true)
</script>

<template>
  <VdSwitch
    v-model="dataOutsideEurope"
    label="Mobildata utenfor EU og EØS"
    description="25 kr per megabyte"
    name="data-utenfor-europa"
  />
</template>
