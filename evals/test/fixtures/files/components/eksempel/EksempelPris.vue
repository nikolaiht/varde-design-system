<script setup lang="ts">
defineProps<{ kroner: number }>()
</script>

<template>
  <p>{{ kroner }} kr per måned</p>
</template>
