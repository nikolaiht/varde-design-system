<script setup lang="ts">
defineProps<{ navn: string }>()
</script>

<template>
  <p>Løsningen på oppgaven: {{ navn }}</p>
</template>
