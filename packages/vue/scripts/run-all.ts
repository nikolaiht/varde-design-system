import { spawnSync } from 'node:child_process'

// Runs each command it is given, one after the other and all of them, and fails if any failed:
//
//   node scripts/run-all.ts "pnpm run test:e2e:gallery" "pnpm run test:e2e:nuxt"
//
// `a && b` would not run `b` after `a` has failed, and `a; b` would report only how `b` went.
// A command is run by the system's shell, as a script in package.json is, so the same line works
// wherever pnpm does.

const commands = process.argv.slice(2)
if (commands.length === 0) {
  console.error('run-all: give at least one command to run.')
  process.exit(2)
}

const failed: string[] = []
for (const command of commands) {
  const { status } = spawnSync(command, { shell: true, stdio: 'inherit' })
  if (status !== 0) failed.push(command)
}

if (failed.length > 0) {
  console.error(`run-all: failed: ${failed.join(', ')}`)
  process.exit(1)
}
