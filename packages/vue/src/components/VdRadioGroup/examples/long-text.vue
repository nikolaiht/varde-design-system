<script setup lang="ts">
import { VdRadioGroup } from '@varde/vue'
import { ref } from 'vue'

const delivery = ref<string>()

const options = [
  {
    value: 'epost',
    label: 'Send skademeldingsbekreftelsen til e-postadressen som er registrert på mobilforsikringen min',
    description: 'Bekreftelsen kommer som regel etter få minutter, men det kan ta opptil et døgn i travle perioder.',
  },
  {
    value: 'post',
    label: 'Send skademeldingsbekreftelsen som brev til adressen som står i forsikringsbeviset mitt',
    description: 'Brevet sendes med vanlig post og er framme tre til fem arbeidsdager etter at skaden er meldt.',
  },
  {
    value: 'ingen',
    label: 'Jeg trenger ingen skademeldingsbekreftelse og vil heller følge skadesaken på Min side',
    disabled: true,
  },
]
</script>

<template>
  <VdRadioGroup
    v-model="delivery"
    legend="Hvordan skal vi sende skademeldingsbekreftelsen når forsikringsselskapet har registrert skaden på mobilen din?"
    description="Du kan når som helst endre dette valget på Min side, og det gjelder for alle skademeldingsbekreftelser senere."
    :options="options"
    error="Velg hvordan skademeldingsbekreftelsen skal sendes før du går videre til neste steg i skademeldingen."
    name="bekreftelse"
    required
  />
</template>
