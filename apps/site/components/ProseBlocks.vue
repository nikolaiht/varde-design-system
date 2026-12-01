<script setup lang="ts">
// The blocks of a write-up from `docs/`, drawn with the components of Varde: paragraphs, lists,
// tables and code. The headings are the page's: a section of the write-up is a section of the page.
import type { Block } from '~/utils/markdown'

defineProps<{
  blocks: Block[]
  /** What a table in these blocks is of, for assistive technology: the heading it stands under. */
  tableCaption: string
}>()

/** The rows of a table by the place of each cell, since a column of a write-up has no name but its heading. */
function tableOf(block: Extract<Block, { type: 'table' }>) {
  return {
    columns: block.header.map((label, index) => ({ key: `c${index}`, label })),
    rows: block.rows.map((cells, index) => ({ id: String(index), cells })),
  }
}
</script>

<template>
  <template
    v-for="(block, index) in blocks"
    :key="index"
  >
    <VdText v-if="block.type === 'paragraph'">
      <ProseInline :text="block.text" />
    </VdText>
    <component
      :is="block.ordered ? 'ol' : 'ul'"
      v-else-if="block.type === 'list'"
      class="prose-list"
    >
      <li
        v-for="item in block.items"
        :key="item"
      >
        <ProseInline :text="item" />
      </li>
    </component>
    <DataTable
      v-else-if="block.type === 'table'"
      :caption="tableCaption"
      :columns="tableOf(block).columns"
      :rows="tableOf(block).rows"
      :row-key="(row) => row.id"
    >
      <template
        v-for="(column, place) in tableOf(block).columns"
        :key="column.key"
        #[column.key]="{ row }"
      >
        <ProseInline :text="row.cells[place] ?? ''" />
      </template>
    </DataTable>
    <CodeBlock
      v-else-if="block.type === 'code'"
      :code="block.text"
      label="Code"
    />
  </template>
</template>

<style scoped>
/* The list is spaced by what it sits in. The base styles of Varde space and indent its items. */
.prose-list {
  margin: 0;
}

.prose-list ::marker {
  color: var(--vd-color-text-subtle);
}
</style>
