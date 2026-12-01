<script setup lang="ts">
import { abonnement } from '~/data/eksempel'
</script>

<template>
  <EksempelPris :kroner="abonnement.prisPerMaaned" />
</template>
