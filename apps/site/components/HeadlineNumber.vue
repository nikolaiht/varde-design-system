<script setup lang="ts">
// The headline of the site: how often a coding agent built a correct screen with the agent layer,
// and without it, in the round the results are read from. Every number in it comes from the
// committed scores and records of that round, each with its own count of runs, and the sentences
// are made from them: `utils/evalText.ts`. With no round stored it says so, and shows no number.
const siteUrl = useSiteUrl()
const { data, error } = await useRounds()
if (error.value) throw createError({ statusCode: 500, statusMessage: `The eval rounds could not be read: ${error.value.message}`, fatal: true })

const round = computed(() => headlineRound(data.value?.rounds ?? []))
const sentences = computed(() => (round.value ? headlineSentences(round.value) : []))
</script>

<template>
  <div data-headline>
    <VdCard
      as="section"
      surface="subtle"
      heading="The measured result"
      :heading-level="2"
    >
      <VdStack
        v-if="round"
        gap="s"
      >
        <VdText
          weight="medium"
          data-headline-counts
        >
          {{ sentences[0] }}
        </VdText>
        <VdText
          v-for="sentence in sentences.slice(1)"
          :key="sentence"
          data-headline-reading
        >
          {{ sentence }}
        </VdText>
        <VdText>
          <a :href="siteUrl('/evals')">Every check, every task and every screen the runs built</a>
        </VdText>
      </VdStack>
      <VdText
        v-else
        data-headline-none
      >
        No round of the eval is stored in this copy of the repository, so there is no result to show.
      </VdText>
    </VdCard>
  </div>
</template>
