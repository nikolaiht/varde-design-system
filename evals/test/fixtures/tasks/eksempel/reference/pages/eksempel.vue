<script setup lang="ts">
import { abonnement } from '~/data/eksempel'
</script>

<template>
  <!-- A solution of the task: what no workspace handed to an agent may hold. -->
  <p>Løsningen på oppgaven: {{ abonnement.navn }} koster {{ abonnement.prisPerMaaned }} kr/md.</p>
</template>
