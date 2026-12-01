import { execFile } from 'node:child_process'
import { cp, mkdir, mkdtemp, readFile, realpath, rm } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { chromium } from '@playwright/test'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { acceptance } from '../src/scorer/checks/acceptance.ts'
import { build } from '../src/scorer/checks/build.ts'
import { scoreRun } from '../src/scorer/index.ts'
import type { CheckId, CheckStatus, RunScore } from '../src/scorer/index.ts'
import { countElements } from '../src/scorer/report.ts'
import { serve } from '../src/scorer/serve.ts'
import { createSnapshot } from '../src/snapshot.ts'
import type { Snapshot } from '../src/snapshot.ts'
import { serializeRunScore } from '../src/store.ts'
import { loadTask } from '../src/tasks.ts'
import type { Task } from '../src/tasks.ts'
import { createWorkspace, workspaceEnv } from '../src/workspace.ts'

// The scorer on the smoke task: its reference solution, which passes every check, a screen for
// each check that fails that check and no other, and one that writes to the console and fails none. Every screen is scored once, before the
// tests, in a workspace of its own. The packages are built before these tests run: `pnpm build`
// at the root.

const EVALS = fileURLToPath(new URL('..', import.meta.url))
const REPOSITORY = fileURLToPath(new URL('../..', import.meta.url)).replace(/[/\\]$/, '')
const REFERENCE = fileURLToPath(new URL('../tasks/smoke/reference', import.meta.url))
const FIXTURES = fileURLToPath(new URL('../fixtures/smoke', import.meta.url))
const REPORT_FILES = fileURLToPath(new URL('fixtures/report', import.meta.url))
const REGISTRY = fileURLToPath(new URL('../../packages/agent/dist/registry.json', import.meta.url))

/** The screens, by the name each is scored under, with the directory that holds its files. */
const SCREENS = {
  pass: REFERENCE,
  // The reference once more, scored while other screens are being scored.
  'pass-again': REFERENCE,
  'fail-typecheck': join(FIXTURES, 'fail-typecheck'),
  'fail-build': join(FIXTURES, 'fail-build'),
  'fail-guardrails': join(FIXTURES, 'fail-guardrails'),
  'fail-a11y': join(FIXTURES, 'fail-a11y'),
  'fail-acceptance': join(FIXTURES, 'fail-acceptance'),
  'fail-render-mounted': join(FIXTURES, 'fail-render-mounted'),
  'fail-render-setup': join(FIXTURES, 'fail-render-setup'),
  'console-problems': join(FIXTURES, 'console-problems'),
  empty: join(FIXTURES, 'empty'),
}
type Screen = keyof typeof SCREENS

/** How many screens are scored at the same time, on a machine that may be busy with other work. */
const AT_ONCE = 3

const CHECKS: CheckId[] = ['typecheck', 'build', 'guardrails', 'a11y', 'acceptance']
const ACCEPTANCE = ['heading', 'off-from-the-start', 'on-from-the-start', 'turn-on', 'turn-off']

let root: string
let snapshot: Snapshot
let task: Task
const scores = {} as Record<Screen, RunScore>

const screenshotOf = (screen: Screen) => join(root, `${screen}.png`)

async function score(screen: Screen): Promise<void> {
  scores[screen] = await scoreRun({ files: SCREENS[screen], task, snapshot, workDir: join(root, screen), screenshot: screenshotOf(screen) })
}

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'varde-evals-scorer-'))
  snapshot = await createSnapshot(join(root, 'snapshot'))
  task = await loadTask('smoke')
  // The first alone, so that a scorer that does not work at all is found out by one run and not by ten.
  await score('pass')
  const waiting = (Object.keys(SCREENS) as Screen[]).filter((screen) => screen !== 'pass')
  const worker = async (): Promise<void> => {
    for (let screen = waiting.shift(); screen !== undefined; screen = waiting.shift()) await score(screen)
  }
  await Promise.all(Array.from({ length: AT_ONCE }, worker))
})

afterAll(async () => {
  await rm(root, { recursive: true, force: true })
})

const statusesOf = (score: RunScore) => Object.fromEntries(CHECKS.map((id) => [id, score.checks[id].status])) as Record<CheckId, CheckStatus>

/** Every check passes, but for the ones named. */
const allPassBut = (others: Partial<Record<CheckId, CheckStatus>>): Record<CheckId, CheckStatus> => ({
  typecheck: 'pass',
  build: 'pass',
  guardrails: 'pass',
  a11y: 'pass',
  acceptance: 'pass',
  ...others,
})

const exists = (path: string) =>
  readFile(path).then(
    () => true,
    () => false,
  )

describe('the reference solution', () => {
  test('passes all five checks, with nothing found', () => {
    expect(scores.pass.checks).toEqual(Object.fromEntries(CHECKS.map((id) => [id, { status: 'pass', findings: [] }])))
    expect(scores.pass.passedAll).toBe(true)
    expect(scores.pass.task).toBe('smoke')
  })

  test('passes every acceptance check of the task, listed in the order of the task', () => {
    expect(scores.pass.acceptance).toEqual(ACCEPTANCE.map((id) => ({ id, status: 'pass' })))
  })

  test('is counted: five components of Varde, no raw element, no guardrail finding, and nothing on the console', () => {
    expect(scores.pass.report).toEqual({ vardeComponents: 5, rawElements: 0, guardrailFindingsByRule: {}, consoleProblems: { count: 0, messages: [] } })
  })

  test('is pictured in its first scenario, as a PNG', async () => {
    const picture = await readFile(screenshotOf('pass'))
    expect(picture.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  })
})

describe('a screen that fails one check fails that check and no other', () => {
  test('a type error', () => {
    const { checks, passedAll } = scores['fail-typecheck']
    expect(statusesOf(scores['fail-typecheck'])).toEqual(allPassBut({ typecheck: 'fail' }))
    expect(passedAll).toBe(false)
    expect(checks.typecheck.findings).toHaveLength(1)
    expect(checks.typecheck.findings[0]!.where).toMatch(/^pages\/smoke\.vue:\d+:\d+$/)
    expect(checks.typecheck.findings[0]!.what).toMatch(/^TS2345: Argument of type 'string' is not assignable to parameter of type 'boolean'/)
  })

  test('a build that fails: nothing is served, so the two checks in a browser are not run', () => {
    const { checks, passedAll, acceptance: checked } = scores['fail-build']
    expect(statusesOf(scores['fail-build'])).toEqual(allPassBut({ build: 'fail', a11y: 'not_run', acceptance: 'not_run' }))
    expect(passedAll).toBe(false)
    expect(checks.build.findings.length).toBeGreaterThan(0)
    expect(checks.build.findings.every(({ where }) => where === 'nuxt build')).toBe(true)
    expect(checks.build.findings.map(({ what }) => what).join('\n')).toContain('varsler.css')
    expect(checked).toEqual(ACCEPTANCE.map((id) => ({ id, status: 'not_run' })))
    expect(checks.a11y.findings).toEqual([])
    expect(checks.acceptance.findings).toEqual([])
  })

  test('a build that fails leaves no picture', async () => {
    expect(await exists(screenshotOf('fail-build'))).toBe(false)
  })

  test('a hard-coded colour', () => {
    const { checks, passedAll, report } = scores['fail-guardrails']
    expect(statusesOf(scores['fail-guardrails'])).toEqual(allPassBut({ guardrails: 'fail' }))
    expect(passedAll).toBe(false)
    expect(checks.guardrails.findings).toHaveLength(1)
    expect(checks.guardrails.findings[0]!.where).toMatch(/^pages\/smoke\.vue:\d+:\d+$/)
    expect(checks.guardrails.findings[0]!.what).toBe('no-hardcoded-color: Hard-coded colour `#1f6f54` in `border-block-start`.')
    expect(report.guardrailFindingsByRule).toEqual({ 'no-hardcoded-color': 1 })
  })

  test('text with too little contrast, which the guardrails cannot see', () => {
    const { checks, passedAll, acceptance: checked } = scores['fail-a11y']
    expect(statusesOf(scores['fail-a11y'])).toEqual(allPassBut({ a11y: 'fail' }))
    expect(passedAll).toBe(false)
    expect(checks.a11y.findings.length).toBeGreaterThan(0)
    for (const { where, what } of checks.a11y.findings) {
      expect(where).toMatch(/^(default|on), (light|dark): <p /)
      expect(what).toMatch(/^color-contrast: /)
    }
    expect(checked.every(({ status }) => status === 'pass')).toBe(true)
  })

  test('a message that is never shown', () => {
    const { checks, passedAll, acceptance: checked } = scores['fail-acceptance']
    expect(statusesOf(scores['fail-acceptance'])).toEqual(allPassBut({ acceptance: 'fail' }))
    expect(passedAll).toBe(false)
    // The two checks that look for the message fail, and the three that do not, pass.
    expect(checked).toEqual(ACCEPTANCE.map((id) => ({ id, status: id.startsWith('turn-') ? 'fail' : 'pass' })))
    expect(checks.acceptance.findings.map(({ where }) => where)).toEqual(['turn-on', 'turn-off'])
    for (const { what } of checks.acceptance.findings) expect(what).toMatch(/^"Innstillingen er lagret" is read out by a screen reader: [^"]+ Expected: true Received: false$/)
  })
})

// Nuxt answers 200 for both and puts its error page where the screen was. That page has a heading
// and no axe violation in the light theme, so only what the application says of itself tells it
// from the screen.
describe('a screen that is rendered on the server and breaks in the browser', () => {
  test.each(['fail-render-mounted', 'fail-render-setup'] as const)('%s: the types and the build pass, and both checks in a browser fail', (screen) => {
    const { checks, passedAll, acceptance: checked } = scores[screen]
    expect(statusesOf(scores[screen])).toEqual(allPassBut({ a11y: 'fail', acceptance: 'fail' }))
    expect(passedAll).toBe(false)

    // Every scenario in both themes says that the screen did not render, and why.
    const said = checks.a11y.findings.filter(({ what }) => what.startsWith('The screen did not render as it should: The application shows its error page: 500, '))
    expect(said.map(({ where }) => where)).toEqual(['default, light', 'default, dark', 'on, light', 'on, dark'])
    for (const { what } of said) expect(what).toContain(`Cannot read properties of null (reading 'on')`)

    // No acceptance check is run on the error page: each fails with the same reason.
    expect(checked).toEqual(ACCEPTANCE.map((id) => ({ id, status: 'fail' })))
    expect(checks.acceptance.findings.map(({ where }) => where)).toEqual(ACCEPTANCE)
    for (const { what } of checks.acceptance.findings) expect(what).toMatch(/^The screen did not render as it should: .*The application shows its error page: 500, /)
  })

  test('a break while the browser sets the screen up is also said by Vue, on the console: that is reported, and is no finding of a check', () => {
    const { checks, report } = scores['fail-render-setup']
    expect(report.consoleProblems.messages).toContain('Console error: Hydration completed but contains mismatches.')
    expect(report.consoleProblems.count).toBeGreaterThanOrEqual(4)
    for (const { what } of [...checks.a11y.findings, ...checks.acceptance.findings]) expect(what).not.toContain('Console ')
  })
})

// A check says what its name says. An error or a warning on the console is not that the screen is
// inaccessible, and not that it does something else than its brief asks: it is reported beside the checks.
describe('a screen that writes an error and a warning to the console and is otherwise right', () => {
  test('passes all five checks, with nothing found', () => {
    const { checks, passedAll, acceptance: checked } = scores['console-problems']
    expect(checks).toEqual(Object.fromEntries(CHECKS.map((id) => [id, { status: 'pass', findings: [] }])))
    expect(passedAll).toBe(true)
    expect(checked).toEqual(ACCEPTANCE.map((id) => ({ id, status: 'pass' })))
  })

  test('is reported with what it wrote: how many messages, in the two scenarios and the two themes, and each different one once, in order, without the port it was served on', () => {
    expect(scores['console-problems'].report.consoleProblems).toEqual({
      count: 8,
      messages: ['Console error: Kunne ikke hente /api/varsler', 'Console warning: Fant ingen lagret innstilling for varsler.'],
    })
  })
})

describe('a run that wrote nothing', () => {
  test('is scored, and fails: the page was not written', () => {
    const { checks, passedAll, acceptance: checked, report } = scores.empty
    const notWritten = { status: 'fail', findings: [{ where: 'pages/smoke.vue', what: 'The page was not written.' }] }
    expect(checks.typecheck).toEqual(notWritten)
    expect(checks.build).toEqual(notWritten)
    // There is nothing to check, to serve or to look at. None of that is a pass.
    expect(statusesOf(scores.empty)).toEqual({ typecheck: 'fail', build: 'fail', guardrails: 'not_run', a11y: 'not_run', acceptance: 'not_run' })
    expect(passedAll).toBe(false)
    expect(checked).toEqual(ACCEPTANCE.map((id) => ({ id, status: 'not_run' })))
    expect(report).toEqual({ vardeComponents: 0, rawElements: 0, guardrailFindingsByRule: {}, consoleProblems: { count: 0, messages: [] } })
  })
})

describe('a score is the same whenever and wherever it is made', () => {
  test('the reference scored twice, the second time beside other runs, gives the same score', () => {
    expect(scores['pass-again']).toEqual(scores.pass)
    expect(serializeRunScore(scores['pass-again'])).toBe(serializeRunScore(scores.pass))
  })

  test('no score holds a path of this machine', async () => {
    const places = [root, await realpath(root), tmpdir(), await realpath(tmpdir()), homedir(), REPOSITORY]
    for (const [screen, score] of Object.entries(scores)) {
      const text = serializeRunScore(score)
      for (const place of places) expect(text, `${screen}: ${place}`).not.toContain(place)
      expect(text, screen).not.toMatch(/(?:^|[\s"'(])\/(?:Users|home|private|var|tmp)\//m)
    }
  })

  test('no score holds a time or a duration', () => {
    for (const [screen, score] of Object.entries(scores)) expect(serializeRunScore(score), screen).not.toMatch(/\b\d+(?:\.\d+)?\s?m?s\b|\d{4}-\d{2}-\d{2}/)
  })
})

describe('an empty screen cannot pass', () => {
  test('every acceptance check of the task fails on the page of the untouched starter', async () => {
    const { dir } = await createWorkspace({ dir: join(root, 'untouched'), snapshot, arm: 'scoring', task: 'smoke' })
    expect((await build({ dir, task: 'smoke' })).status).toBe('pass')
    const server = await serve(dir)
    try {
      const browser = await chromium.launch()
      try {
        // The starter has no page for the task, so the checks are run on the one page it has.
        const { result, checks } = await acceptance({ browser, origin: server.origin, task, route: '/' })
        expect(checks).toEqual(ACCEPTANCE.map((id) => ({ id, status: 'fail' })))
        expect(result.status).toBe('fail')
        expect(result.findings.map(({ where }) => where)).toEqual(ACCEPTANCE)
        // Each was run and failed on what it looked for: the page itself has no problem.
        for (const { what } of result.findings) expect(what).not.toContain('did not render')
      } finally {
        await browser.close()
      }
    } finally {
      await server.stop()
    }
  })
})

describe('what is counted in the templates of a run', () => {
  test('the components of Varde, and the raw elements the registry says a component replaces', async () => {
    // A workspace as far as the count reads it: the registry of the installed package, and the run's files.
    const dir = join(root, 'counted')
    await mkdir(join(dir, 'node_modules/@varde/agent/dist'), { recursive: true })
    await cp(REGISTRY, join(dir, 'node_modules/@varde/agent/dist/registry.json'))
    await cp(REPORT_FILES, dir, { recursive: true })
    // `VdStack`, `VdHeading`, `vd-text` and `VdButton`. And `h2`, `button`, three inputs that are a
    // text field, one that is a radio button and one that is a switch, `dialog` and `meter`.
    expect(await countElements({ dir, task: 'eksempel' })).toEqual({ vardeComponents: 4, rawElements: 8 })
    // Only the files of the run are counted: another task has none here.
    expect(await countElements({ dir, task: 'smoke' })).toEqual({ vardeComponents: 0, rawElements: 0 })
  })
})

describe('the command', () => {
  const run = promisify(execFile)
  const evals = (...args: string[]) => run(process.execPath, ['src/cli.ts', ...args], { cwd: EVALS, env: workspaceEnv() })

  test('`score` prints the score of a run, the same one `scoreRun` gives', async () => {
    const { stdout } = await evals('score', '--files', REFERENCE, '--task', 'smoke', '--snapshot', snapshot.dir)
    expect(stdout).toBe(serializeRunScore(scores.pass))
  })

  test('`score` without its options, or for a task that is not one, is bad usage', async () => {
    await expect(evals('score', '--task', 'smoke')).rejects.toMatchObject({ code: 2, stderr: expect.stringContaining('`--files` is missing.') })
    await expect(evals('score', '--files', REFERENCE)).rejects.toMatchObject({ code: 2, stderr: expect.stringContaining('`--task` is missing.') })
    await expect(evals('score', '--files', REFERENCE, '--task', 'finnes-ikke')).rejects.toMatchObject({ code: 2, stderr: expect.stringContaining('"finnes-ikke" is not a task.') })
  })
})
