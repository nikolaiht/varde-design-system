<script setup lang="ts" generic="Row">
// A table of what the registry or the token list holds. The first column names the row. A table
// that is wider than the page scrolls sideways inside its own box, and the page does not: on a
// phone the columns keep a width they can be read at.
const props = defineProps<{
  /** The name of the table for assistive technology. It is not drawn: a heading above says the same. */
  caption: string
  /**
   * The columns, in order. The cell of a column is the slot named by its `key`. A column with a
   * `width`, a CSS length, is that wide, and the columns without one share the rest. With widths,
   * tables under each other on a page have their columns in line.
   */
  columns: { key: string; label: string; width?: string }[]
  /** The width under which the table scrolls sideways and is not made narrower, as a CSS length. */
  minWidth?: string
  rows: Row[]
  /** What tells one row from another. */
  rowKey: (row: Row) => string
}>()

defineSlots<Record<string, (slotProps: { row: Row }) => unknown>>()

const box = useTemplateRef<HTMLElement>('box')
const scrollable = useScrollable(box)

const hasWidths = computed(() => props.columns.some((column) => column.width !== undefined))

const rowHeader = computed(() => props.columns[0])
const cells = computed(() => props.columns.slice(1))
</script>

<template>
  <!-- A box that scrolls takes keyboard focus, so what is out of sight can be reached with the arrow keys. -->
  <div
    ref="box"
    class="data-table"
    :tabindex="scrollable ? 0 : undefined"
    :role="scrollable ? 'region' : undefined"
    :aria-label="scrollable ? `${caption}, table` : undefined"
  >
    <table
      class="data-table__table"
      :class="{ 'data-table__table--fixed': hasWidths }"
      :style="{ minInlineSize: minWidth }"
    >
      <caption class="data-table__caption">
        {{ caption }}
      </caption>
      <colgroup v-if="hasWidths">
        <col
          v-for="column in columns"
          :key="column.key"
          :style="{ inlineSize: column.width }"
        >
      </colgroup>
      <thead>
        <tr>
          <th
            v-for="column in columns"
            :key="column.key"
            class="data-table__heading"
            scope="col"
          >
            {{ column.label }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="row in rows"
          :key="rowKey(row)"
        >
          <th
            v-if="rowHeader"
            class="data-table__cell"
            scope="row"
          >
            <slot
              :name="rowHeader.key"
              :row="row"
            />
          </th>
          <td
            v-for="column in cells"
            :key="column.key"
            class="data-table__cell"
          >
            <slot
              :name="column.key"
              :row="row"
            />
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.data-table {
  overflow-x: auto;
}

/*
 * Never narrower than its columns can be read at: under that the box scrolls. The first column
 * starts at the edge of the text above the table, so the cells have no room before them.
 */
.data-table__table {
  inline-size: 100%;
  min-inline-size: 34rem;
  border-collapse: collapse;
  text-align: start;
}

/* The columns are as wide as they are said to be, whatever is in them. */
.data-table__table--fixed {
  table-layout: fixed;
}

/* Read out as the name of the table, and not drawn. */
.data-table__caption {
  position: absolute;
  inline-size: 1px;
  block-size: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.data-table__heading {
  padding-block: var(--vd-space-s);
  padding-inline: 0 var(--vd-space-l);
  border-block-end: var(--vd-border-width-default) solid var(--vd-color-border-strong);
  color: var(--vd-color-text-subtle);
  font-size: var(--vd-font-size-s);
  font-weight: var(--vd-font-weight-medium);
  text-align: start;
  white-space: nowrap;
}

.data-table__cell {
  padding-block: var(--vd-space-m);
  padding-inline: 0 var(--vd-space-l);
  border-block-end: var(--vd-border-width-default) solid var(--vd-color-border-default);
  font-weight: var(--vd-font-weight-regular);
  text-align: start;
  vertical-align: top;
}

.data-table__heading:last-child,
.data-table__cell:last-child {
  padding-inline-end: 0;
}
</style>
