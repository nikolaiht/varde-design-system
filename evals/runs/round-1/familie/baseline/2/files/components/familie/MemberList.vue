<script setup lang="ts">
import type { Member } from '~/data/familie'
import { formatGb } from './format'

defineProps<{
  members: Member[]
}>()
</script>

<template>
  <VdStack
    as="ul"
    gap="s"
    class="member-list"
  >
    <VdCard
      v-for="member in members"
      :key="member.id"
      as="li"
    >
      <VdStack
        direction="horizontal"
        justify="between"
        align="baseline"
        gap="m"
        wrap
      >
        <VdStack gap="2xs">
          <VdText
            as="p"
            weight="bold"
          >
            {{ member.name }}
          </VdText>
          <VdText
            as="p"
            tone="subtle"
          >
            {{ member.number }}
          </VdText>
        </VdStack>
        <VdText as="p">
          {{ formatGb(member.usedGb) }} GB brukt
        </VdText>
      </VdStack>
    </VdCard>
  </VdStack>
</template>

<style scoped>
.member-list {
  margin: 0;
  padding: 0;
  list-style: none;
}
</style>
