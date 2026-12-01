# @varde/vue

Varde is a small design system for Vue 3: components built on native HTML elements, styled only with the design tokens of `@varde/tokens`, in a light and a dark theme. This package holds the components and a Nuxt module that sets them up.

Build screens from Varde components and tokens. Do not use a raw HTML element where a Varde component exists, and do not hard-code colours, spacing or type sizes: use the `--vd-` custom properties.

## Installation

### In a Nuxt application

```sh
pnpm add @varde/vue @varde/tokens
```

Add the module to `nuxt.config.ts`:

```ts
export default defineNuxtConfig({
  modules: ['@varde/vue/nuxt'],
})
```

The module loads the stylesheets and makes every component available in templates without an import.

### In a Vue application

```sh
pnpm add @varde/vue @varde/tokens
```

Load the three stylesheets once, in this order, where the application starts:

```ts
import '@varde/tokens/tokens.css'
import '@varde/tokens/base.css'
import '@varde/vue/style.css'
```

Import each component by name from `@varde/vue`.

## Usage

```vue
<script setup lang="ts">
import { VdButton, VdHeading, VdStack, VdTextField } from '@varde/vue'
import { ref } from 'vue'

const email = ref('')
</script>

<template>
  <form
    novalidate
    @submit.prevent
  >
    <VdStack gap="m">
      <VdHeading :level="1">
        Nyhetsbrev
      </VdHeading>
      <VdTextField
        v-model="email"
        label="E-post"
        type="email"
        autocomplete="email"
      />
      <VdButton
        variant="primary"
        type="submit"
      >
        Meld meg på
      </VdButton>
    </VdStack>
  </form>
</template>
```

Varde fields report errors through their `error` prop and do not use the browser's own validation, so a form should set `novalidate`. Without it, the browser shows its own message for an `email` or `url` field and stops the submit before your validation runs.

In a Nuxt application, leave out the import from `@varde/vue`.

## Components

| Component | What it is |
| --- | --- |
| `VdAlert` | A message with a tone: info, success, warning or danger. |
| `VdButton` | A button, or a link that looks like one. |
| `VdCard` | A bordered surface that groups content, with an optional heading and link. |
| `VdDialog` | A modal dialog with a title, a body and actions. |
| `VdHeading` | A heading, level 1 to 6, with its size set apart from its level. |
| `VdMeter` | A bar that shows a value within a range, with the value as text. |
| `VdRadioGroup` | A group of radio buttons with a legend. |
| `VdStack` | A layout that places its children in a row or a column with a gap between them. |
| `VdSwitch` | An on/off switch with a label. |
| `VdText` | A run of body text in a chosen size, tone and weight. |
| `VdTextField` | A single-line text input with a label. |
