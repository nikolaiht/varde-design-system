import type { Ref } from 'vue'

/**
 * Whether the content of an element is wider than the element, so that it scrolls sideways. A box
 * that scrolls has to take keyboard focus, or its content is out of reach without a pointer, and
 * a box that does not scroll should not be a stop on the way through the page. It is `false` on
 * the server and until the element has been measured.
 */
export function useScrollable(element: Readonly<Ref<HTMLElement | null>>): Ref<boolean> {
  const scrollable = ref(false)
  let observer: ResizeObserver | undefined

  onMounted(() => {
    const box = element.value
    if (box === null) return
    const measure = (): void => {
      scrollable.value = box.scrollWidth > box.clientWidth + 1
    }
    observer = new ResizeObserver(measure)
    observer.observe(box)
    // What is inside may change size while the box does not.
    for (const child of box.children) observer.observe(child)
    measure()
  })
  onBeforeUnmount(() => observer?.disconnect())

  return scrollable
}
