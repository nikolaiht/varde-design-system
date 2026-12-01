<script setup lang="ts">
import { VdHeading, VdStack, VdText } from '@varde/vue'
</script>

<template>
  <!-- The level follows the outline of the page. The size follows the room the heading has. -->
  <VdStack gap="s">
    <VdHeading
      :level="1"
      size="xl"
    >
      Bruk i utlandet
    </VdHeading>
    <VdHeading
      :level="2"
      size="m"
    >
      Priser utenfor EU og EØS
    </VdHeading>
    <VdText>Prisene gjelder per minutt og per megabyte.</VdText>
  </VdStack>
</template>
