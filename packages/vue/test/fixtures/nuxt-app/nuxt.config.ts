// The application the end-to-end test in `e2e/nuxt.spec.ts` builds and serves. It uses Varde the
// way the README says to: the two packages installed, and the module listed here.
export default defineNuxtConfig({
  compatibilityDate: '2026-11-29',
  modules: ['@varde/vue/nuxt'],
  // The copy is Norwegian bokmål, and the document says so. Hyphenation and screen readers go by it.
  app: { head: { title: 'Varde i Nuxt', htmlAttrs: { lang: 'nb' } } },
  // Vue says where the server's markup and the browser's differ in an attribute, a class or a
  // style only when this is on. Without it a production build reports a mismatch in text or
  // structure and nothing else, and the end-to-end test would not see the rest.
  debug: { hydration: true },
  telemetry: false,
})
