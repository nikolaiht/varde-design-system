import { addComponent, defineNuxtModule } from '@nuxt/kit'
import type { NuxtModule } from '@nuxt/schema'

/** The components the module registers, each under its own name. */
const COMPONENT_NAMES = [
  'VdAlert',
  'VdButton',
  'VdCard',
  'VdDialog',
  'VdHeading',
  'VdMeter',
  'VdRadioGroup',
  'VdStack',
  'VdSwitch',
  'VdText',
  'VdTextField',
] as const

/**
 * The Nuxt module of Varde. List it in `modules` as `@varde/vue/nuxt`. It makes every component
 * usable in a template without an import, and loads the three stylesheets in the order they
 * build on each other: the tokens, the base styles, then the components.
 */
const module: NuxtModule = defineNuxtModule({
  meta: {
    name: '@varde/vue',
    configKey: 'varde',
  },
  setup(_options, nuxt) {
    for (const name of COMPONENT_NAMES) {
      addComponent({ name, export: name, filePath: '@varde/vue' })
    }
    nuxt.options.css.push('@varde/tokens/tokens.css', '@varde/tokens/base.css', '@varde/vue/style.css')
  },
})

export default module
