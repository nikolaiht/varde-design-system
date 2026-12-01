<script setup lang="ts">
// The choice of theme: light, dark, or whichever the system asks for. It sets `data-theme` on the
// root element, which is how `@varde/tokens` is told to show one theme, and the choice holds on
// every page of the site.
import type { ThemeChoice } from '~/composables/useTheme'

const { choice, choose } = useTheme()

const OPTIONS: { value: ThemeChoice; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

const chosen = computed<string | undefined>({
  get: () => choice.value,
  set: (value) => {
    const option = OPTIONS.find((candidate) => candidate.value === value)
    if (option) choose(option.value)
  },
})
</script>

<template>
  <VdRadioGroup
    v-model="chosen"
    legend="Theme"
    description="System follows the setting of your device."
    direction="horizontal"
    :options="OPTIONS"
  />
</template>
