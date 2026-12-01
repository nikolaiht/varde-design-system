<script setup lang="ts">
import { VdRadioGroup } from '@varde/vue'
import { ref } from 'vue'

const delivery = ref('hjem')

const options = [
  { value: 'hjem', label: 'Hjem til deg', description: 'Et bud kommer med mobilen to arbeidsdager etter reparasjonen.' },
  { value: 'verksted', label: 'Hent på verkstedet', description: 'Klar til henting dagen etter reparasjonen.' },
  { value: 'automat', label: 'Pakkeautomat', description: 'Ikke tilgjengelig der du bor.', disabled: true },
]
</script>

<template>
  <VdRadioGroup
    v-model="delivery"
    legend="Hvor skal vi levere mobilen etter reparasjonen?"
    :options="options"
    name="levering"
  />
</template>
