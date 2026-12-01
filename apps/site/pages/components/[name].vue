<script setup lang="ts">
// The page of one component. All of it is read from the registry: nothing about a component is
// written here.
const route = useRoute()
const found = componentByName(String(route.params.name))
if (found === undefined) throw createError({ statusCode: 404, statusMessage: `There is no component named ${String(route.params.name)}.`, fatal: true })
const component = found

const AVOID_COLUMNS = [
  { key: 'situation', label: 'Situation', width: '40%' },
  { key: 'instead', label: 'Use instead' },
]
const PROP_COLUMNS = [
  { key: 'name', label: 'Prop', width: '10rem' },
  { key: 'type', label: 'Type', width: '15rem' },
  { key: 'fallback', label: 'Default', width: '9rem' },
  { key: 'description', label: 'Description' },
]
const MODEL_COLUMNS = [
  { key: 'name', label: 'Model', width: '10rem' },
  { key: 'type', label: 'Type', width: '15rem' },
  { key: 'description', label: 'Description' },
]
const EVENT_COLUMNS = [
  { key: 'name', label: 'Event', width: '10rem' },
  { key: 'payload', label: 'Payload', width: '15rem' },
  { key: 'description', label: 'Description' },
]
const SLOT_COLUMNS = [
  { key: 'name', label: 'Slot', width: '10rem' },
  { key: 'description', label: 'Description' },
]
const EXPOSED_COLUMNS = [
  { key: 'name', label: 'Name', width: '10rem' },
  { key: 'type', label: 'Type', width: '15rem' },
  { key: 'description', label: 'Description' },
]

/** How a model is bound: `modelValue` is the one a plain `v-model` binds. */
function bindingOf(model: string): string {
  return model === 'modelValue' ? 'v-model' : `v-model:${model}`
}
</script>

<template>
  <SiteShell
    :title="component.name"
    :lead="component.purpose"
  >
    <div class="component__measure">
      <CodeBlock
        :code="component.import"
        :label="`How to import ${component.name}`"
      />
    </div>

    <PageSection heading="When to use">
      <BulletList :items="component.useWhen" />
    </PageSection>

    <PageSection
      heading="When not to use"
      wide
    >
      <DataTable
        v-if="component.avoidWhen.length > 0"
        caption="When not to use"
        :columns="AVOID_COLUMNS"
        :rows="component.avoidWhen"
        :row-key="(row) => row.situation"
      >
        <template #situation="{ row }">
          <InlineText :text="row.situation" />
        </template>
        <template #instead="{ row }">
          <InlineText :text="row.instead" />
        </template>
      </DataTable>
      <VdText v-else>
        The registry names no situation in which another component should be used in its place.
      </VdText>
    </PageSection>

    <PageSection
      heading="Props"
      wide
    >
      <DataTable
        v-if="component.props.length > 0"
        caption="Props"
        :columns="PROP_COLUMNS"
        min-width="52rem"
        :rows="component.props"
        :row-key="(row) => row.name"
      >
        <template #name="{ row }">
          <VdStack gap="xs">
            <code class="component__code component__code--name">{{ row.name }}</code>
            <VdText
              v-if="row.required"
              as="span"
              size="s"
              tone="subtle"
            >
              Required
            </VdText>
          </VdStack>
        </template>
        <template #type="{ row }">
          <code class="component__code">{{ row.type }}</code>
        </template>
        <template #fallback="{ row }">
          <code
            v-if="row.default !== undefined"
            class="component__code"
          >{{ row.default }}</code>
          <VdText
            v-else
            as="span"
            tone="subtle"
          >
            None
          </VdText>
        </template>
        <template #description="{ row }">
          <VdStack gap="s">
            <VdText><InlineText :text="row.description" /></VdText>
            <VdText
              v-if="row.guidance"
              tone="subtle"
            >
              <InlineText :text="row.guidance" />
            </VdText>
          </VdStack>
        </template>
      </DataTable>
      <VdText v-else>
        This component takes no props.
      </VdText>
    </PageSection>

    <PageSection
      v-if="component.models.length > 0"
      heading="Models"
      wide
    >
      <DataTable
        caption="Models"
        :columns="MODEL_COLUMNS"
        :rows="component.models"
        :row-key="(row) => row.name"
      >
        <template #name="{ row }">
          <code class="component__code component__code--name">{{ bindingOf(row.name) }}</code>
        </template>
        <template #type="{ row }">
          <code class="component__code">{{ row.type }}</code>
        </template>
        <template #description="{ row }">
          <InlineText :text="row.description" />
        </template>
      </DataTable>
    </PageSection>

    <PageSection
      v-if="component.events.length > 0"
      heading="Events"
      wide
    >
      <DataTable
        caption="Events"
        :columns="EVENT_COLUMNS"
        :rows="component.events"
        :row-key="(row) => row.name"
      >
        <template #name="{ row }">
          <code class="component__code component__code--name">{{ row.name }}</code>
        </template>
        <template #payload="{ row }">
          <code class="component__code">{{ row.payload }}</code>
        </template>
        <template #description="{ row }">
          <VdStack gap="s">
            <VdText><InlineText :text="row.description" /></VdText>
            <VdText
              v-if="row.guidance"
              tone="subtle"
            >
              <InlineText :text="row.guidance" />
            </VdText>
          </VdStack>
        </template>
      </DataTable>
    </PageSection>

    <PageSection
      v-if="component.slots.length > 0"
      heading="Slots"
      wide
    >
      <DataTable
        caption="Slots"
        :columns="SLOT_COLUMNS"
        :rows="component.slots"
        :row-key="(row) => row.name"
      >
        <template #name="{ row }">
          <code class="component__code component__code--name">{{ row.name }}</code>
        </template>
        <template #description="{ row }">
          <VdStack gap="s">
            <VdText><InlineText :text="row.description" /></VdText>
            <VdText
              v-if="row.guidance"
              tone="subtle"
            >
              <InlineText :text="row.guidance" />
            </VdText>
          </VdStack>
        </template>
      </DataTable>
    </PageSection>

    <PageSection
      v-if="component.exposed.length > 0"
      heading="Exposed"
      wide
    >
      <VdText>What a template ref to the component can be asked to do.</VdText>
      <DataTable
        caption="Exposed"
        :columns="EXPOSED_COLUMNS"
        :rows="component.exposed"
        :row-key="(row) => row.name"
      >
        <template #name="{ row }">
          <code class="component__code component__code--name">{{ row.name }}</code>
        </template>
        <template #type="{ row }">
          <code class="component__code">{{ row.type }}</code>
        </template>
        <template #description="{ row }">
          <InlineText :text="row.description" />
        </template>
      </DataTable>
    </PageSection>

    <PageSection heading="Accessibility">
      <BulletList :items="component.accessibility" />
    </PageSection>

    <PageSection
      v-if="component.composition.length > 0"
      heading="Composition"
    >
      <BulletList :items="component.composition" />
    </PageSection>

    <PageSection
      heading="Examples"
      wide
    >
      <VdText tone="subtle">
        Each example is rendered live, with its source under it. Their text is Norwegian, the language of the screens Varde is made for.
      </VdText>
      <VdStack gap="2xl">
        <ExampleBlock
          v-for="example in component.examples"
          :key="example.file"
          :component="component.name"
          :example="example"
        />
      </VdStack>
    </PageSection>
  </SiteShell>
</template>

<style scoped>
.component__measure {
  max-inline-size: var(--vd-size-content-max);
}

/* The typeface is the monospaced one of the system the page is read on: see `InlineText.vue`. */
.component__code {
  font-family: ui-monospace, monospace;
  font-size: var(--vd-font-size-s);
  overflow-wrap: break-word;
}

/* A name is read as one word, and is never broken. */
.component__code--name {
  white-space: nowrap;
}
</style>
