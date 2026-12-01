<script setup lang="ts">
// One example on the page of its component: its title, what it shows, the example itself, live,
// and its source.
defineProps<{
  /** The name of the component: `VdButton`. */
  component: string
  /** The example, as the registry holds it. */
  example: { file: string; title: string; shows: string; source: string }
}>()

const headingId = useId()
</script>

<template>
  <section
    :data-example="example.file"
    :aria-labelledby="headingId"
  >
    <VdStack gap="m">
      <VdStack gap="xs">
        <VdHeading
          :id="headingId"
          :level="3"
        >
          {{ example.title }}
        </VdHeading>
        <VdText tone="subtle">
          <InlineText :text="example.shows" />
        </VdText>
      </VdStack>
      <ExampleFrame
        :component="component"
        :file="example.file"
        :title="example.title"
      />
      <CodeBlock
        :code="example.source"
        :label="`Source of the example ${example.title}`"
      />
    </VdStack>
  </section>
</template>
