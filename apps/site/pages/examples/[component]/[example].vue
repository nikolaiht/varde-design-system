<script setup lang="ts">
// One example of a component, alone in a document: what `ExampleFrame` shows in its frame on the
// page of the component. It has no navigation and no heading of its own. The example is the
// whole of it, as it is in the gallery the examples are checked in.
const route = useRoute()
const id = `${String(route.params.component)}/${String(route.params.example)}`
const load = exampleLoader(id)
if (load === undefined) throw createError({ statusCode: 404, statusMessage: `There is no example ${id}.`, fatal: true })
const Example = defineAsyncComponent(load)

// The text of the examples is Norwegian bokmål, and the document says so.
useHead({ title: `${id} · Varde`, htmlAttrs: { lang: 'nb' } })

/**
 * A link in an example leads to a page of the application the example is taken from, which this
 * site does not have. The link is shown and takes focus as it would there, and following it is
 * stopped here, so the frame keeps showing the example.
 */
function stayOnExample(event: MouseEvent): void {
  if (event.target instanceof Element && event.target.closest('a[href]') !== null) event.preventDefault()
}

// Set once the example is interactive, so a test knows when a click will be heard.
const hydrated = ref(false)
onMounted(() => {
  hydrated.value = true
})
</script>

<template>
  <main
    class="example"
    :data-hydrated="hydrated ? '' : undefined"
    @click.capture="stayOnExample"
  >
    <Example />
  </main>
</template>

<style scoped>
/* Room around the example, so a focus ring drawn outside a component is inside the frame. */
.example {
  padding: var(--vd-space-m);
}
</style>
