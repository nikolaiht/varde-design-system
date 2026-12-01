# Varde Min side

The self-service application for Varde customers. Built with Nuxt and the Varde design system: the packages `@varde/vue` and `@varde/tokens`, set up in `nuxt.config.ts`. Their documentation is in each package's `README.md` under `node_modules`.

- `pages/`: one file per screen.
- `components/`: components that belong to one screen, in a folder named after it.
- `data/`: the data each screen reads. Do not change these files.
- `composables/useScenario.ts`: which scenario a screen is shown in.

Scripts: `pnpm typecheck`, `pnpm lint`, `pnpm build`.
