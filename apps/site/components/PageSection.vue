<script setup lang="ts">
// A part of a page under a level 2 heading. The section is named by its heading. Its content is
// spaced as a column, and held to the measure of a line of text unless it is `wide`, which is
// for a table or an example.
defineProps<{
  heading: string
  /** The content takes the width of the page, not the measure of a line of text. */
  wide?: boolean
}>()

const headingId = useId()
</script>

<template>
  <section
    class="page-section"
    :class="{ 'page-section--measure': !wide }"
    :aria-labelledby="headingId"
  >
    <VdStack gap="m">
      <VdHeading
        :id="headingId"
        :level="2"
      >
        {{ heading }}
      </VdHeading>
      <slot />
    </VdStack>
  </section>
</template>

<style scoped>
.page-section--measure {
  max-inline-size: var(--vd-size-content-max);
}
</style>
