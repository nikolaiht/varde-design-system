export default defineNuxtConfig({
  compatibilityDate: '2026-11-30',
  modules: ['@varde/vue/nuxt'],
  app: { head: { title: 'Varde Min side', htmlAttrs: { lang: 'nb' } } },
  telemetry: false,
})
