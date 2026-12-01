import { fileURLToPath } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

const fromHere = (path: string): string => fileURLToPath(new URL(path, import.meta.url))

export default defineConfig(({ mode }) => ({
  // In the `gallery` mode (`vite --mode gallery`) what is served is the gallery: a page that
  // renders the example files, for the whole-system checks in `e2e/` and for looking at a
  // component while building it.
  root: mode === 'gallery' ? fromHere('./gallery') : undefined,
  plugins: [vue()],
  resolve: {
    alias: [
      // Inside this package, `@varde/vue` is the source entry. The example files import their
      // components from the package name, as an application does, so what a reader copies from an
      // example works unchanged. `tsconfig.json` maps the same name for the type checker.
      { find: /^@varde\/vue$/, replacement: fromHere('./src/index.ts') },
    ],
  },
  build: {
    // `vite build` writes the package: `dist/index.js` with the components, `dist/nuxt.js` with
    // the Nuxt module, and `dist/style.css` with the styles of every component and the styles
    // they share. `vue-tsc` writes the declarations beside them (`tsconfig.build.json`).
    lib: {
      entry: { index: fromHere('./src/index.ts'), nuxt: fromHere('./src/nuxt.ts') },
      formats: ['es'],
      fileName: (_format, entryName) => `${entryName}.js`,
      cssFileName: 'style',
    },
    // The stylesheet is published as it was written. A minifier rewrites values (`transparent`
    // becomes a hex colour), and what the package ships has to be free of hard-coded colours,
    // which `test/package.test.ts` checks. The application's own build minifies it.
    cssMinify: false,
    rolldownOptions: {
      // What the application provides, and the package's own dependency. None of it is bundled.
      external: ['vue', '@nuxt/kit', /^@varde\/tokens(\/|$)/],
    },
  },
}))
