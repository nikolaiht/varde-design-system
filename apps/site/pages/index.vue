<script setup lang="ts">
// The front page: the problem in two sentences, the measured result, and the way into the site.
const siteUrl = useSiteUrl()

/** The two sentences of the problem, shortened from the RFC, `docs/rfc/0001-agent-ready-design-system.md`. */
const PROBLEM =
  'More and more of the screens a product team builds with its design system are built by coding agents, and an agent does not know the team’s components. Given a package and a README written for people, it tends to reach for raw HTML, invent colours and spacing, or use a component in a way its author did not intend.'

const PARTS = [
  {
    path: '/components',
    heading: 'Components',
    text: 'What each component is for, when to use it and when not to, its props, and its examples, rendered live with their source.',
  },
  {
    path: '/tokens',
    heading: 'Tokens',
    text: 'Every design token with its value in the light and the dark theme, and what it is for.',
  },
  {
    path: '/evals',
    heading: 'Evals',
    text: 'How it is measured whether an agent builds a correct screen, with and without the agent layer. The results of the round, and the screen every run built.',
  },
]
</script>

<template>
  <SiteShell
    title="A design system that coding agents can use correctly"
    :lead="PROBLEM"
  >
    <div class="front__measure">
      <HeadlineNumber />
    </div>
    <PageSection heading="What is here">
      <VdText>
        Varde is a small design system for Vue and Nuxt, with a layer made for coding agents: structured metadata for every component,
        instructions, lookup tools, and guardrails that say what to use instead. This site is built from that same metadata.
      </VdText>
      <VdStack
        as="ul"
        gap="m"
      >
        <VdCard
          v-for="part in PARTS"
          :key="part.path"
          as="li"
          :heading="part.heading"
          :heading-level="3"
          :href="siteUrl(part.path)"
        >
          <VdText>{{ part.text }}</VdText>
        </VdCard>
      </VdStack>
    </PageSection>
  </SiteShell>
</template>

<style scoped>
.front__measure {
  max-inline-size: var(--vd-size-content-max);
}
</style>
