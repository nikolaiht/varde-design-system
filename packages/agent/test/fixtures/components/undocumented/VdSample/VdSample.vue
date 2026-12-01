<script setup lang="ts">
// Nothing here has a JSDoc description: not the prop, the model, the event, the slot or the
// exposed function.
export interface VdSampleProps {
  label: string
}

defineProps<VdSampleProps>()

const open = defineModel<boolean>({ default: false })

defineEmits<{
  choose: [id: string]
}>()

defineSlots<{
  default?(): unknown
}>()

defineExpose({
  reset: (): void => {
    open.value = false
  },
})
</script>

<template>
  <div>
    {{ label }}
    <slot />
  </div>
</template>
