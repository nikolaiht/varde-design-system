// Marks the compiled `varde` command as a program that can be run. The compiler writes
// `dist/cli.js` as it writes any file, and what `bin` in the manifest names is run by its path.
// It runs after `tsc` in `pnpm run build`.
import { chmod } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

await chmod(fileURLToPath(new URL('../dist/cli.js', import.meta.url)), 0o755)
