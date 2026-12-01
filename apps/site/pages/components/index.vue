<script setup lang="ts">
// Every component of the registry, with what it is for, and the way to its page.
const siteUrl = useSiteUrl()
</script>

<template>
  <SiteShell
    title="Components"
    :lead="`The ${registry.package.name} package, as its registry describes it: what each component is for, and the page that says how to use it.`"
  >
    <div class="components__measure">
      <VdStack
        as="ul"
        gap="m"
      >
        <VdCard
          v-for="component in registry.components"
          :key="component.name"
          as="li"
          :heading="component.name"
          :heading-level="2"
          :href="siteUrl(`/components/${component.name}`)"
        >
          <VdText><InlineText :text="component.purpose" /></VdText>
        </VdCard>
      </VdStack>
    </div>
  </SiteShell>
</template>

<style scoped>
.components__measure {
  max-inline-size: var(--vd-size-content-max);
}
</style>
