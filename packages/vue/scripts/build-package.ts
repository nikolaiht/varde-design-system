// Runs `vite build` for production, whatever started it. It is the first step of `pnpm run build`.
//
// Vite builds for production unless `NODE_ENV` already says something else, and it does when the
// build is started by a test runner or from a shell that has set it. The components are then
// compiled as for development: with other scope ids, other render code and the comments of the
// templates kept. The package built from the same sources is then another one, and so is
// everything that is a hash of it, such as the snapshot a round of the eval harness is tied to.
//
// `NODE_ENV` is set before Vite and the configuration are loaded, and not in `vite.config.ts`:
// the Vue compiler chooses between its development and its production build when it is first
// imported, and the configuration imports it.
process.env.NODE_ENV = 'production'

// Imported here and not at the top, where an import is run before anything else in the file.
const { build } = await import('vite')
await build()

// Nothing is exported. This makes the file a module, which is what may `await` at its top level.
export {}
