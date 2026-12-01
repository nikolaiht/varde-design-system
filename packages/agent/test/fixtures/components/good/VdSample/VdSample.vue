<script setup lang="ts">
export interface VdSampleProps {
  /** The visible label of the sample. */
  label: string
  /** How loud the sample is. Default: `quiet`. */
  tone?: 'quiet' | 'loud'
  /**
   * How many times the sample repeats, which is said
   * on two lines. Default: `1`.
   */
  count?: number
  /** The one kind of sample there is. */
  kind?: 'only'
}

const { label, tone = 'quiet', count = 1, kind } = defineProps<VdSampleProps>()

/** Whether the sample is open. */
const open = defineModel<boolean>({ default: false })

/** What the sample is filtered by. */
const query = defineModel<string>('query')

/** The part of the sample that is chosen, or `undefined` when none is. */
const choice = defineModel<string | undefined>('choice')

const emit = defineEmits<{
  /** The sample was chosen. */
  choose: [id: string]
}>()

defineSlots<{
  /** What the sample shows. */
  default?(): unknown
  /** What follows the sample. */
  footer?(): unknown
}>()

defineExpose({
  /** Puts the sample back as it was. */
  reset: (): void => {
    open.value = false
    query.value = undefined
    choice.value = undefined
  },
})
</script>

<template>
  <div
    :data-tone="tone"
    :data-count="count"
    :data-kind="kind"
  >
    <button
      type="button"
      @click="emit('choose', label)"
    >
      {{ label }}
    </button>
    <slot />
    <slot name="footer" />
  </div>
</template>
