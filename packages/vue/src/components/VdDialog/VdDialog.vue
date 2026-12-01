<script setup lang="ts">
import { onBeforeUnmount, onMounted, useId, useTemplateRef, watch } from 'vue'
import VdIcon from '../../internal/VdIcon.vue'
import VdButton from '../VdButton/VdButton.vue'
import VdHeading from '../VdHeading/VdHeading.vue'

export interface VdDialogProps {
  /** What the dialog is about or asks. It is the dialog's heading, an `<h2>`, and its accessible name. */
  title: string
  /**
   * `danger` marks a dialog that confirms something that cannot be undone, with an icon beside
   * the title. Default: `default`.
   */
  tone?: 'default' | 'danger'
  /** How wide the dialog is at most: `s` for a short question, `m` for a form or longer text. Default: `m`. */
  size?: 's' | 'm'
  /** The accessible name of the close button. Default: `Lukk`. */
  closeLabel?: string
}

const { title, tone = 'default', size = 'm', closeLabel = 'Lukk' } = defineProps<VdDialogProps>()

/** Whether the dialog is shown. Default: `false`. */
const open = defineModel<boolean>('open', { default: false })

const emit = defineEmits<{
  /**
   * The dialog has closed. Closing is acted on in the native `close` event, so Escape, the close
   * button, a form with `method="dialog"` inside it and `open` set to `false` all end the same
   * way: `open` is `false` and `close` is emitted, once for each time it closes.
   *
   * A `@cancel` listener falls through to the native element and hears Escape, but the close
   * button closes the dialog directly, without `cancel`, so it is not a guard against closing.
   */
  close: []
}>()

defineSlots<{
  /** The body: what the dialog says or asks for. */
  default?(): unknown
  /**
   * The buttons that answer the dialog, shown below the body. Put `autofocus` on the one that
   * changes the least, so that is where focus starts.
   */
  actions?(): unknown
}>()

/** The class on `<html>` that keeps the page behind an open dialog from scrolling. */
const LOCK_CLASS = 'vd-dialog-open'

const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const header = useTemplateRef<HTMLElement>('header')
const actions = useTemplateRef<HTMLElement>('actions')
const titleId = useId()

/**
 * Removes the scroll lock unless a dialog is still open as a modal. The page is asked, so no
 * count is kept that could fall out of step with it. This dialog is always closed first.
 */
function releaseScrollLock(): void {
  if (document.querySelector('.vd-dialog:modal') === null) document.documentElement.classList.remove(LOCK_CLASS)
}

/**
 * Brings the element in line with `open`. It is called from the mounted hook and from a watcher
 * only, neither of which runs on the server, so the server renders a closed `<dialog>` whatever
 * `open` is, and so does the first render in the browser. `showModal()` throws on a dialog that
 * already has the `open` attribute, which is why the template never sets it.
 */
function syncWithModel(): void {
  const element = dialog.value
  if (element === null) return
  if (open.value) {
    if (!element.open) element.showModal()
    document.documentElement.classList.add(LOCK_CLASS)
  } else {
    if (element.open) element.close()
    releaseScrollLock()
  }
}

/**
 * The heights of the header and the actions, given to the stylesheet as two custom properties on
 * the dialog. Where the two are held in place, the stylesheet makes them the dialog's scroll
 * padding, so a control the browser scrolls into view on focus stops clear of them and not
 * underneath. Both depend on the title, the actions and the width, so they are measured, and
 * only in the browser: the server's markup and the first render carry no style. A closed dialog
 * measures 0, and is measured again when it opens.
 */
let sizeObserver: ResizeObserver | undefined

function publishHeldSizes(): void {
  dialog.value?.style.setProperty('--vd-dialog-header-size', `${header.value?.offsetHeight ?? 0}px`)
  dialog.value?.style.setProperty('--vd-dialog-actions-size', `${actions.value?.offsetHeight ?? 0}px`)
}

onMounted(() => {
  sizeObserver = new ResizeObserver(publishHeldSizes)
  if (header.value) sizeObserver.observe(header.value)
  if (actions.value) sizeObserver.observe(actions.value)
  syncWithModel()
})
// After the render, so what the dialog holds is in the page when the browser picks where focus goes.
watch(open, syncWithModel, { flush: 'post' })
// The actions are only there while their slot is filled.
watch(
  actions,
  (now, before) => {
    if (before) sizeObserver?.unobserve(before)
    if (now) sizeObserver?.observe(now)
    publishHeldSizes()
  },
  { flush: 'post' },
)

onBeforeUnmount(() => {
  sizeObserver?.disconnect()
  // Closed before it is removed, so the browser puts focus back where it was, as on any close.
  if (dialog.value?.open) dialog.value.close()
  releaseScrollLock()
})

/**
 * The native `close` event is the one place a close is acted on. It follows every close: Escape
 * (after `cancel`, which this component neither listens to nor prevents), the close button, a
 * `method="dialog"` form and `close()` called above.
 *
 * The browser sends the event in a task of its own, after the close. If `open` was set back to
 * `true` in the meantime, the dialog is open again when the event arrives: the close is still
 * reported, but the model and the scroll lock belong to the dialog that is open now.
 */
function onNativeClose(): void {
  if (!dialog.value?.open) {
    releaseScrollLock()
    open.value = false
  }
  emit('close')
}
</script>

<template>
  <dialog
    ref="dialog"
    class="vd-dialog"
    :class="`vd-dialog--size-${size}`"
    :aria-labelledby="titleId"
    @close="onNativeClose"
  >
    <div
      ref="header"
      class="vd-dialog__header"
    >
      <!-- A second sign of the tone, beside the colour. The title says what the dialog is. -->
      <VdIcon
        v-if="tone === 'danger'"
        name="danger"
        class="vd-dialog__tone-icon"
      />
      <VdHeading
        :id="titleId"
        class="vd-dialog__title"
        :level="2"
        size="xl"
      >
        {{ title }}
      </VdHeading>
      <VdButton
        class="vd-dialog__close"
        variant="ghost"
        :aria-label="closeLabel"
        @click="dialog?.close()"
      >
        <VdIcon name="close" />
      </VdButton>
    </div>
    <div class="vd-dialog__body">
      <slot />
    </div>
    <div
      v-if="$slots.actions"
      ref="actions"
      class="vd-dialog__actions"
    >
      <slot name="actions" />
    </div>
  </dialog>
</template>

<style scoped>
/*
 * The browser centres a modal dialog with `margin: auto`, and that is left as it is: no margin
 * is set here. The border is a real border, not only a surface and a shadow: in forced colours
 * the surface, the shadow and the backdrop's colour are all replaced, and the border is what
 * still shows where the dialog ends.
 *
 * The dialog is never wider or taller than the viewport less a margin on each side, so at 320
 * pixels its content reflows, and when the content is taller than the room there is, the dialog
 * scrolls. It is the one scroller: it always holds the close button, so it can be scrolled from
 * the keyboard. The padding is on its three parts, not on the dialog, so the header and the
 * actions reach its edges when they are held in place.
 */
.vd-dialog {
  box-sizing: border-box;
  inline-size: 100%;
  max-block-size: calc(100% - 2 * var(--vd-space-m));
  padding: 0;
  border: var(--vd-border-width-default) solid var(--vd-color-border-strong);
  border-radius: var(--vd-radius-l);
  background-color: var(--vd-color-surface-raised);
  color: var(--vd-color-text-default);
  box-shadow: var(--vd-shadow-raised);
  overflow: auto;
  overscroll-behavior: contain;
  /*
   * A word that is wider than the space it has is hyphenated, by the rules of the language the
   * page states in `lang`. Where the browser has no rules for that language, or a part still
   * does not fit, the word is broken where it must be, not left to stick out.
   */
  hyphens: auto;
  overflow-wrap: break-word;
}

.vd-dialog--size-s {
  max-inline-size: min(calc(var(--vd-size-content-max) / 2), calc(100% - 2 * var(--vd-space-m)));
}

.vd-dialog--size-m {
  max-inline-size: min(calc(var(--vd-size-content-max) * 0.75), calc(100% - 2 * var(--vd-space-m)));
}

.vd-dialog::backdrop {
  background-color: var(--vd-color-overlay-backdrop);
}

/*
 * Opening: the dialog and the backdrop fade in, and the dialog rises a little. `@starting-style`
 * is where the transition starts from when the dialog is first drawn. A browser without it
 * shows the dialog at once.
 */
.vd-dialog[open] {
  opacity: 1;
  translate: 0 0;
  transition:
    opacity var(--vd-duration-fast) var(--vd-easing-standard),
    translate var(--vd-duration-fast) var(--vd-easing-standard);
}

.vd-dialog[open]::backdrop {
  opacity: 1;
  transition: opacity var(--vd-duration-fast) var(--vd-easing-standard);
}

@starting-style {
  .vd-dialog[open] {
    opacity: 0;
    translate: 0 var(--vd-space-s);
  }

  .vd-dialog[open]::backdrop {
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .vd-dialog[open],
  .vd-dialog[open]::backdrop {
    transition: none;
  }
}

.vd-dialog__header {
  display: flex;
  align-items: start;
  gap: var(--vd-space-s);
  padding: var(--vd-space-l) var(--vd-space-l) var(--vd-space-s);
}

/*
 * In a dialog that scrolls, the header stays at the top and the actions at the bottom, with the
 * dialog's surface behind them so the body does not show through. So a dialog that opens with
 * focus on an action still shows its title, and the actions are in reach wherever the body is
 * scrolled to.
 *
 * Only where the viewport is tall enough to leave the body room between them. Below that the
 * three parts scroll as one, so all of the body can still be brought into view. A media query
 * cannot read a token: 25rem is 400 pixels at the default text size.
 *
 * What is held in place covers part of the scroller, so the scroller is told how much: its scroll
 * padding is the two heights the script measures, and with each the room a focus ring takes
 * outside its control, which is the ring's width at its offset. A control that is scrolled into
 * view when it takes focus then stops below the header and above the actions, ring and all.
 * Where nothing is held, there is no scroll padding.
 */
@media (min-height: 25rem) {
  .vd-dialog {
    --vd-dialog-focus-ring-room: calc(var(--vd-focus-ring-width) + var(--vd-focus-ring-offset));

    scroll-padding-block-start: calc(var(--vd-dialog-header-size, 0px) + var(--vd-dialog-focus-ring-room));
    scroll-padding-block-end: calc(var(--vd-dialog-actions-size, 0px) + var(--vd-dialog-focus-ring-room));
  }

  .vd-dialog__header,
  .vd-dialog__actions {
    position: sticky;
    z-index: 1;
    background-color: var(--vd-color-surface-raised);
  }

  .vd-dialog__header {
    inset-block-start: 0;
  }

  .vd-dialog__actions {
    inset-block-end: 0;
  }
}

/* Lined up with the first line of the title, whose line is taller than the icon. */
.vd-dialog__tone-icon {
  margin-block-start: var(--vd-space-xs);
  color: var(--vd-color-text-danger);
}

/*
 * In forced colours the icon is set to the system's text colour, the colour of the title beside
 * it, and its shape is the sign.
 */
@media (forced-colors: active) {
  .vd-dialog__tone-icon {
    color: CanvasText;
  }
}

.vd-dialog__title {
  flex: 1;
  min-inline-size: 0;
  /* Centred on the close button when it is one line, which the button is taller than. */
  align-self: center;
}

.vd-dialog__close {
  flex: none;
}

.vd-dialog__body {
  padding: var(--vd-space-s) var(--vd-space-l) var(--vd-space-m);
}

/* Without actions the body is the last part, and has the dialog's padding below it. */
.vd-dialog__body:last-child {
  padding-block-end: var(--vd-space-l);
}

/* The actions sit at the end of the line, and wrap onto more lines when they do not fit on one. */
.vd-dialog__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: end;
  gap: var(--vd-space-s);
  padding: var(--vd-space-s) var(--vd-space-l) var(--vd-space-l);
}
</style>

<style>
/* On <html>, outside the component, so it cannot be scoped. */
.vd-dialog-open {
  overflow: hidden;
}
</style>
