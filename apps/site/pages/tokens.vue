<script setup lang="ts">
// Every token of `@varde/tokens`: the custom property that carries it, its value in each theme,
// and what it is for. The values are read from the token list of the package.
import type { TokenEntry } from '@varde/tokens'

const groups = tokenGroups()

/** The same widths in every table, so the columns of one group are in line with those of the next. */
const COLUMNS = [
  { key: 'name', label: 'Token', width: '21rem' },
  { key: 'light', label: 'Light', width: '12rem' },
  { key: 'dark', label: 'Dark', width: '12rem' },
  { key: 'purpose', label: 'Purpose' },
]

/**
 * What a sample of a colour is filled with: the value of the token in the theme of its column,
 * whichever theme the page is in. It is the one place a colour is set from a value and not from a
 * custom property, because a custom property has only the value of the theme that is showing.
 */
function sampleOf(token: TokenEntry, theme: 'light' | 'dark'): { backgroundColor: string } | undefined {
  return token.type === 'color' ? { backgroundColor: token.value[theme] } : undefined
}
</script>

<template>
  <SiteShell
    title="Tokens"
    lead="The design tokens of Varde. A component, and a screen built with the components, takes every colour, size and space from these, as a CSS custom property."
  >
    <div class="tokens__measure">
      <ThemeSwitch />
    </div>
    <PageSection
      v-for="group in groups"
      :key="group.title"
      :heading="group.title"
      wide
    >
      <DataTable
        :caption="group.title"
        :columns="COLUMNS"
        min-width="60rem"
        :rows="group.tokens"
        :row-key="(row) => row.name"
      >
        <template #name="{ row }">
          <code class="tokens__code tokens__code--name">{{ row.cssVar }}</code>
        </template>
        <template #light="{ row }">
          <span class="tokens__value">
            <span
              v-if="row.type === 'color'"
              class="tokens__sample"
              :style="sampleOf(row, 'light')"
            />
            <code class="tokens__code">{{ row.value.light }}</code>
          </span>
        </template>
        <template #dark="{ row }">
          <span class="tokens__value">
            <span
              v-if="row.type === 'color'"
              class="tokens__sample"
              :style="sampleOf(row, 'dark')"
            />
            <code class="tokens__code">{{ row.value.dark }}</code>
          </span>
        </template>
        <template #purpose="{ row }">
          {{ row.description }}
        </template>
      </DataTable>
    </PageSection>
  </SiteShell>
</template>

<style scoped>
.tokens__measure {
  max-inline-size: var(--vd-size-content-max);
}

/* The typeface is the monospaced one of the system the page is read on: see `InlineText.vue`. */
.tokens__code {
  font-family: ui-monospace, monospace;
  font-size: var(--vd-font-size-s);
  overflow-wrap: break-word;
}

/* A name is read as one word, and is never broken. */
.tokens__code--name {
  white-space: nowrap;
}

/* A sample and its value on one line, the sample first. */
.tokens__value {
  display: flex;
  align-items: center;
  gap: var(--vd-space-s);
}

/* The border shows the extent of a sample that has the colour of the page. */
.tokens__sample {
  flex: none;
  box-sizing: border-box;
  inline-size: var(--vd-size-control);
  block-size: var(--vd-size-control);
  border: var(--vd-border-width-default) solid var(--vd-color-border-strong);
  border-radius: var(--vd-radius-s);
}
</style>
