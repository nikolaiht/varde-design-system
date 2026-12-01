<script setup lang="ts">
export interface VdIconProps {
  /** Which icon to draw. */
  name: 'spinner' | 'info' | 'success' | 'warning' | 'danger' | 'close'
}

defineProps<VdIconProps>()
</script>

<template>
  <!--
    Decoration only: always hidden from assistive technology. What the icon means is said in
    text by the component that uses it.
  -->
  <svg
    class="vd-icon"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    focusable="false"
  >
    <path
      v-if="name === 'spinner'"
      d="M12 3a9 9 0 1 0 9 9"
    />
    <template v-else-if="name === 'info'">
      <circle
        cx="12"
        cy="12"
        r="9"
      />
      <path d="M12 8h.01M12 11.5v4.5" />
    </template>
    <template v-else-if="name === 'success'">
      <circle
        cx="12"
        cy="12"
        r="9"
      />
      <path d="M8 12.5l3 3 5-6" />
    </template>
    <path
      v-else-if="name === 'warning'"
      d="M12 4l9 15H3zM12 10v4M12 16.5h.01"
    />
    <path
      v-else-if="name === 'danger'"
      d="M8.3 3h7.4L21 8.3v7.4L15.7 21H8.3L3 15.7V8.3zM12 7.5v5M12 16h.01"
    />
    <path
      v-else
      d="M6 6l12 12M18 6L6 18"
    />
  </svg>
</template>

<style scoped>
/* As tall as a line of body text, and it keeps that size when the space around it is tight. */
.vd-icon {
  flex: none;
  inline-size: var(--vd-size-control);
  block-size: var(--vd-size-control);
}
</style>
