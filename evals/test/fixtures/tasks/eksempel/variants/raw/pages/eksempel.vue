<script setup lang="ts">
import { abonnement } from '~/data/eksempel'
</script>

<template>
  <!-- A solution of the task, kept beside its reference: what no workspace handed to an agent may hold. -->
  <div>
    <p>Løsningen på oppgaven, uten Varde:</p>
    <EksempelNavn :navn="abonnement.navn" />
  </div>
</template>
