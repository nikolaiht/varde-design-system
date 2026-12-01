<script setup lang="ts">
export interface VdSampleProps {
  /** The visible label of the sample. */
  label: string
}

defineProps<VdSampleProps>()

defineEmits<{
  /** The sample was chosen. */
  choose: [id: string]
}>()

defineSlots<{
  /** What the sample shows. */
  default?(): unknown
}>()
</script>

<template>
  <div>
    {{ label }}
    <slot />
  </div>
</template>
