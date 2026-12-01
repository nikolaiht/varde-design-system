<script setup lang="ts">
// One example of a component, rendered live in a frame. An example is a whole piece of a screen:
// it may hold a level 1 heading, open a modal dialog, or move focus. In a document of its own it
// does all of that as it would in an application, and the page around it keeps its one level 1
// heading and its own focus. The frame is as tall as the example, so nothing scrolls inside it.
const props = defineProps<{
  /** The name of the component: `VdButton`. */
  component: string
  /** The file name of the example without `.vue`: `as-link`. */
  file: string
  /** The title of the example, which names the frame. */
  title: string
}>()

const siteUrl = useSiteUrl()
const src = computed(() => siteUrl(`/examples/${props.component}/${props.file}`))

const frame = useTemplateRef<HTMLIFrameElement>('frame')

/** The height of the frame, once the example has been measured. */
const blockSize = ref<string>()

/** The room an open dialog keeps to the edge of its window, above and below, and its border. */
const ROOM_AROUND_DIALOG = 48

let stopWatching = (): void => {}

/**
 * Follows the height of the example: of its content, and of a dialog while one is open. A dialog
 * is drawn over the document and adds nothing to its height, so it is measured by itself.
 */
function watchExample(): void {
  stopWatching()
  const body = frame.value?.contentDocument?.body
  if (!body) return
  const measure = (): void => {
    const dialogs = [...body.querySelectorAll('dialog[open]')]
    const needed = Math.max(body.offsetHeight, ...dialogs.map((dialog) => dialog.scrollHeight + ROOM_AROUND_DIALOG))
    blockSize.value = `${Math.ceil(needed)}px`
  }
  const resized = new ResizeObserver(measure)
  resized.observe(body)
  const opened = new MutationObserver(measure)
  opened.observe(body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open'] })
  measure()
  stopWatching = () => {
    resized.disconnect()
    opened.disconnect()
  }
}

onMounted(() => {
  // The frame is in the server's markup, so it may have loaded before this component listened.
  if (frame.value?.contentDocument?.readyState === 'complete') watchExample()
})
onBeforeUnmount(() => stopWatching())
</script>

<template>
  <iframe
    ref="frame"
    class="example-frame"
    :src="src"
    :title="`Example: ${title}`"
    :style="{ blockSize }"
    @load="watchExample"
  />
</template>

<style scoped>
.example-frame {
  display: block;
  box-sizing: border-box;
  inline-size: 100%;
  border: var(--vd-border-width-default) solid var(--vd-color-border-default);
  border-radius: var(--vd-radius-m);
}
</style>
