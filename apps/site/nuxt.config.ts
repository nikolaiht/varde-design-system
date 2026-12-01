import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadRegistry } from '@varde/agent'

// The documentation site of Varde. `nuxt generate` writes it as static files to `.output/public`:
// there is no server, and nothing is fetched from anywhere else when a page is read.

/**
 * Every page there is, said outright, so a page nothing links to is still written: the pages of
 * the navigation, one page for each component of the registry, and one document for each example,
 * which a component page shows in a frame.
 */
const registry = loadRegistry()

/**
 * Where the eval results are read from when the site is generated: the harness with its stored
 * rounds, the screens `pnpm evals render` wrote into the public files of the site, and the
 * write-up of the feedback loop. `data/rounds.ts` reads them, on the server only.
 */
const REPOSITORY = fileURLToPath(new URL('../..', import.meta.url))
const EVALS = {
  evals: join(REPOSITORY, 'evals'),
  rendered: fileURLToPath(new URL('public/runs', import.meta.url)),
  writeUp: join(REPOSITORY, 'docs', 'feedback-loop', 'README.md'),
}

/** Every task a stored round has, each once: a task has a page of its own. */
function storedTasks(): string[] {
  const runs = join(EVALS.evals, 'runs')
  const tasks = new Set<string>()
  for (const round of readdirSync(runs, { withFileTypes: true })) {
    if (!round.isDirectory()) continue
    let manifest: { tasks: string[] }
    try {
      manifest = JSON.parse(readFileSync(join(runs, round.name, 'manifest.json'), 'utf8')) as { tasks: string[] }
    } catch {
      continue
    }
    for (const task of manifest.tasks) tasks.add(task)
  }
  return [...tasks]
}

const routes = [
  '/',
  '/components',
  '/tokens',
  '/evals',
  '/evals/feedback-loop',
  ...storedTasks().map((task) => `/evals/${task}`),
  ...registry.components.map((component) => `/components/${component.name}`),
  ...registry.components.flatMap((component) => component.examples.map((example) => `/examples/${component.name}/${example.file}`)),
]

/**
 * Sets the theme a reader chose before the page is drawn, so a page never shows in one theme and
 * then the other. It is the same choice, under the same key, that `composables/useTheme.ts` reads
 * and writes. Without a choice the attribute is left off and the theme follows the system.
 */
const APPLY_STORED_THEME =
  "try{var t=localStorage.getItem('varde-theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}"

export default defineNuxtConfig({
  compatibilityDate: '2026-12-01',
  // The module of Varde, as an application lists it: the components without imports, and the
  // three stylesheets in their order.
  modules: ['@varde/vue/nuxt'],
  // Read on the server, when the pages are written, and part of nothing a browser is sent.
  runtimeConfig: { evals: EVALS },
  app: {
    head: {
      title: 'Varde',
      htmlAttrs: { lang: 'en' },
      meta: [
        {
          name: 'description',
          content:
            'Varde is a small design system for Vue and Nuxt, made so that coding agents use it correctly, with evals that measure whether they do.',
        },
      ],
      script: [{ key: 'stored-theme', innerHTML: APPLY_STORED_THEME }],
    },
  },
  nitro: {
    // Always plain static files in `.output/public`, also on a host Nitro would otherwise pick its own layout for.
    preset: 'static',
    // The pages are the ones listed, and links are not followed to find more: the links inside an
    // example lead to pages of the application the example is taken from, which are not here. A
    // page that cannot be written stops the build. Without `failOnError` it is logged and left out.
    prerender: { routes, crawlLinks: false, failOnError: true },
  },
  // Vue says where the server's markup and the browser's differ in an attribute, a class or a
  // style only when this is on. The end-to-end tests fail on anything written to the console, so
  // with it they see every mismatch.
  debug: { hydration: true },
  telemetry: false,
})
