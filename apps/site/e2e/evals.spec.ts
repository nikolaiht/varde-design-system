import { existsSync, readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import { findAxeViolations, recordPageProblems } from '../../../packages/vue/e2e/checks'
import {
  ARM_LABELS,
  ARMS,
  CHECK_LABELS,
  CHECKS,
  countOf,
  filesOf,
  HEADLINE,
  intervalOf,
  manifestOf,
  mean,
  median,
  ownCounts,
  percent,
  ROUND_NAMES,
  runsOf,
  scoresOf,
  splitsOf,
  STATUS_WORDS,
  titleOf,
  WRITE_UP,
  written,
} from './stored'

// The eval results on the site, held against the files they are read from: `evals/runs` as it is
// committed. Nothing a page must show is written out here. The screens of the runs are rendered
// before the site is generated (`pnpm run render`, which the web server of these tests runs), so
// a frame has a screen in it.

const THEMES = ['light', 'dark'] as const

const round = manifestOf(HEADLINE)
const scores = scoresOf(HEADLINE)
const runs = runsOf(HEADLINE)
const splits = splitsOf()
const label = HEADLINE.replaceAll('-', ' ')

/** Every task a stored round has: each has a page. */
const TASKS = [...new Set(ROUND_NAMES.flatMap((name) => manifestOf(name).tasks))]
const TRIALS = ROUND_NAMES.filter((name) => manifestOf(name).tasks.every((task) => splits[task] === 'harness'))

const PAGES = ['/evals', '/evals/feedback-loop', ...TASKS.map((task) => `/evals/${task}`)]

async function open(page: Page, path: string): Promise<void> {
  await page.goto(path)
  await expect(page.locator('[data-hydrated]')).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
}

/** Brings every frame of the page into view, one after the other, and waits until the screen in it is drawn: a frame loads when it is near. */
async function loadFrames(page: Page): Promise<void> {
  for (const frame of await page.locator('iframe').all()) {
    await frame.scrollIntoViewIfNeeded()
    await expect(frame.contentFrame().locator('h1').first()).toBeVisible()
  }
}

/**
 * What a browser writes to the console about a frame of this kind, and not about the page. A
 * screen that marks a control with `autofocus`, as the answer of a dialog is marked, is not given
 * focus when it loads inside a frame of another origin: the browser keeps a frame from taking
 * focus from the page around it, and says so. The control still gets focus when its dialog opens.
 */
const FROM_THE_SANDBOX = ['Blocked autofocusing on a']

const runCard = (page: Page, name: string): Locator => page.locator(`[data-run="${name}"]`)

for (const theme of THEMES) {
  for (const path of PAGES) {
    test(`${path} in the ${theme} theme: no console problems, one h1, no axe violations`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme })
      const problems = recordPageProblems(page)
      await open(page, path)
      await loadFrames(page)
      await expect(page.locator('h1')).toHaveCount(1)
      await expect(page.locator('h1')).toBeVisible()
      // The frames are part of what axe reads, so the screen of each run is checked where it is shown.
      expect(await findAxeViolations(page)).toEqual([])
      expect(problems.filter(({ problem }) => !FROM_THE_SANDBOX.some((part) => problem.includes(part)))).toEqual([])
    })
  }
}

for (const path of PAGES) {
  test(`${path} fits a phone: nothing scrolls the page sideways at 320 pixels`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 })
    await open(page, path)
    const { content, viewport } = await page.evaluate(() => ({ content: document.documentElement.scrollWidth, viewport: document.documentElement.clientWidth }))
    expect(content).toBeLessThanOrEqual(viewport)
    await expect(page.locator('h1')).toBeVisible()
  })
}

test('/evals gives the share of each arm with its count, its own number of runs and its interval, as the scores of the round hold them', async ({ page }) => {
  await open(page, '/evals')
  await expect(page.getByRole('heading', { level: 2, name: `The result of ${label}` })).toBeVisible()
  for (const arm of ARMS) {
    const stored = scores.arms[arm].all.passedAll
    const card = page.locator(`[data-headline-arm="${arm}"]`)
    await expect(card.getByRole('heading', { name: ARM_LABELS[arm] })).toBeVisible()
    await expect(card.locator('[data-count]')).toHaveText(`${countOf(stored)} runs`)
    await expect(card).toContainText(`passed every check (${percent(stored.share)})`)
    await expect(card.locator('[data-interval]')).toHaveText(`95 % interval: ${intervalOf(stored)}`)
  }
  const setting = page.locator('[data-round-setting]')
  await expect(setting).toContainText(`${round.tasks.length} tasks`)
  await expect(setting).toContainText(`${round.runsPerCell} runs of each in each arm`)
  await expect(setting).toContainText(round.model)
  await expect(setting).toContainText(String(round.effort))
  await expect(setting).toContainText(round.date)
})

test('/evals says in a sentence whether the intervals overlap, as the scores say', async ({ page }) => {
  await open(page, '/evals')
  const sentence = page.locator('[data-overlap-sentence]')
  await expect(sentence).toContainText(intervalOf(scores.arms['agent-layer'].all.passedAll))
  await expect(sentence).toContainText(intervalOf(scores.arms.baseline.all.passedAll))
  if (scores.intervalsOverlap.all) {
    await expect(sentence).toContainText('intervals of the two arms overlap')
    await expect(sentence).toContainText('shows no difference in how often a screen is correct')
  } else {
    await expect(sentence).toContainText('do not overlap')
    await expect(sentence).not.toContainText('no difference')
  }
})

test('/evals has the share of each check and of each split, each with its own count of runs', async ({ page }) => {
  await open(page, '/evals')
  const line = (share: Parameters<typeof countOf>[0]) => `${countOf(share)} (${percent(share.share)}), interval ${intervalOf(share)}`

  const checks = page.getByRole('table', { name: 'The share of runs that passed each check' })
  for (const check of CHECKS) {
    const row = checks.getByRole('row').filter({ has: page.getByRole('rowheader', { name: CHECK_LABELS[check], exact: true }) })
    for (const [index, arm] of ARMS.entries()) await expect(row.getByRole('cell').nth(index)).toHaveText(line(scores.arms[arm].all.checks[check]))
  }
  const every = checks.getByRole('row').filter({ has: page.getByRole('rowheader', { name: 'Every check', exact: true }) })
  for (const [index, arm] of ARMS.entries()) await expect(every.getByRole('cell').nth(index)).toHaveText(line(scores.arms[arm].all.passedAll))

  const bySplit = page.getByRole('table', { name: 'The share of runs that passed every check, by the split of the tasks' })
  for (const [set, name] of [['all', 'All tasks'], ['dev', 'Development tasks'], ['heldOut', 'Held-out tasks']] as const) {
    const row = bySplit.getByRole('row').filter({ has: page.getByRole('rowheader', { name, exact: true }) })
    for (const [index, arm] of ARMS.entries()) await expect(row.getByRole('cell').nth(index)).toHaveText(line(scores.arms[arm][set].passedAll))
    await expect(row.getByRole('cell').nth(2)).toHaveText(scores.intervalsOverlap[set] ? 'Yes' : 'No')
  }
})

test('/evals has the mean and the median of the turns, the time and the cost of a run in each arm, with the number of runs', async ({ page }) => {
  await open(page, '/evals')
  const table = page.getByRole('table', { name: 'Turns, time and cost of a run, by arm' })
  const rows = [
    ['Turns', (run: (typeof runs)[number]) => run.record.turns, 1],
    ['Seconds', (run: (typeof runs)[number]) => run.record.durationMs / 1000, 0],
    ['Cost in USD, as the sessions reported it', (run: (typeof runs)[number]) => run.record.costUsd, 2],
  ] as const
  for (const [name, read, decimals] of rows) {
    const row = table.getByRole('row').filter({ has: page.getByRole('rowheader', { name, exact: true }) })
    for (const [index, arm] of ARMS.entries()) {
      const values = runs.filter((run) => run.arm === arm && run.record.outcome !== 'infra_error').map(read)
      await expect(row.getByRole('cell').nth(index)).toHaveText(`mean ${written(mean(values), decimals)}, median ${written(median(values), decimals)} (n = ${values.length})`)
    }
  }
})

test('/evals lists every task of the round with a link to its page, and each page is there', async ({ page, request }) => {
  await open(page, '/evals')
  const table = page.getByRole('table', { name: 'The tasks of the round' })
  for (const task of round.tasks) {
    const link = table.locator(`[data-task-link="${task}"]`)
    await expect(link).toHaveText(titleOf(task))
    await expect(link).toHaveAttribute('href', `/evals/${task}`)
    expect((await request.get(`/evals/${task}`)).status(), task).toBe(200)
    const row = table.getByRole('row').filter({ has: page.locator(`[data-task-link="${task}"]`) })
    for (const [index, arm] of ARMS.entries()) {
      const cell = runs.filter((run) => run.task === task && run.arm === arm && run.record.outcome !== 'infra_error')
      await expect(row.getByRole('cell').nth(index + 1)).toHaveText(`${cell.filter((run) => run.score?.passedAll).length} of ${cell.length} runs passed every check`)
    }
  }
})

test('/evals says how it was measured and names the README of the harness', async ({ page }) => {
  await open(page, '/evals')
  const section = page.locator('section').filter({ has: page.getByRole('heading', { level: 2, name: 'How it was measured' }) })
  await expect(section).toContainText('evals/README.md')
  await expect(section).toContainText('Wilson interval')
  await expect(page.locator('main').getByRole('link', { name: /What the loop found/ })).toHaveAttribute('href', '/evals/feedback-loop')
})

test('the trials of the harness are listed apart from the round, a superseded one as that with its reason, and none is in the headline', async ({ page }) => {
  await open(page, '/evals')
  expect(TRIALS.length).toBeGreaterThan(0)
  for (const name of TRIALS) {
    const manifest = manifestOf(name)
    const trial = page.locator(`[data-trial="${name}"]`)
    await expect(trial).toContainText(manifest.model)
    await expect(trial).toContainText(manifest.date)
    if (manifest.superseded) {
      await expect(trial.getByRole('heading')).toContainText('(superseded)')
      await expect(trial.locator('[data-superseded]')).toContainText(manifest.superseded.reason)
    } else {
      await expect(trial.getByRole('heading')).not.toContainText('superseded')
    }
    // A trial is under its own heading, after the results, and not among them.
    await expect(page.locator('section').filter({ has: page.getByRole('heading', { level: 2, name: `The result of ${label}` }) })).not.toContainText(name.replaceAll('-', ' '))
  }
  // The headline is of the round alone: its counts are the round's, which no trial adds to.
  for (const arm of ARMS) await expect(page.locator(`[data-headline-arm="${arm}"] [data-count]`)).toHaveText(`${countOf(scores.arms[arm].all.passedAll)} runs`)
})

for (const path of ['/', '/evals', '/evals/feedback-loop']) {
  test(`${path}: a share never has another number of runs under it than its own`, async ({ page }) => {
    await open(page, path)
    const own = ownCounts()
    const text = await page.locator('main').innerText()
    const shares = [...text.matchAll(/\b(\d+) of (\d+)\b/g)]
    if (path !== '/evals/feedback-loop' || existsSync(WRITE_UP)) expect(shares.length).toBeGreaterThan(0)
    for (const [found, , of] of shares) expect(own.has(Number(of)), `"${found}" on ${path}`).toBe(true)
    // The round is not three runs of ten tasks in each arm unless its manifest says so.
    for (const total of [30, 60]) if (!own.has(total)) expect(text).not.toMatch(new RegExp(`of ${total}\\b`))
  })
}

test('the front page gives the count of each arm with its number of runs, says whether that is a difference, and what the round does show', async ({ page }) => {
  await open(page, '/')
  await expect(page.locator('main')).toContainText('coding agents')
  const counts = page.locator('[data-headline-counts]')
  await expect(counts).toContainText(label)
  for (const arm of ARMS) await expect(counts).toContainText(`${countOf(scores.arms[arm].all.passedAll)} runs`)

  const reading = page.locator('[data-headline]')
  if (scores.intervalsOverlap.all) await expect(reading).toContainText('shows no difference in how often a screen is correct')
  else await expect(reading).not.toContainText('no difference')

  // The turns and the time of a run in each arm, each with its number of runs.
  const of = (arm: (typeof ARMS)[number]) => runs.filter((run) => run.arm === arm && run.record.outcome !== 'infra_error')
  for (const arm of ARMS) {
    const turns = written(median(of(arm).map((run) => run.record.turns)), 1)
    const seconds = written(median(of(arm).map((run) => run.record.durationMs / 1000)), 0)
    await expect(reading).toContainText(`a median of ${turns} turns and ${seconds} seconds (n = ${of(arm).length})`)
  }
  await expect(page.locator('[data-placeholder]')).toHaveCount(0)
  await expect(reading.getByRole('link')).toHaveAttribute('href', '/evals')
})

// One development task and one held-out task, the two that have a run that failed in each arm between them.
for (const task of ['familie', 'tjenester'].filter((id) => round.tasks.includes(id))) {
  test(`/evals/${task} has the title of the brief and both arms side by side, each run with its checks, what they found, its source and its screen`, async ({ page }) => {
    await open(page, `/evals/${task}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(titleOf(task))
    await expect(page.getByRole('heading', { level: 1 })).toHaveAttribute('lang', 'nb')

    const arms = page.locator('[data-arm]')
    // The round that counts comes first on the page, and a superseded round of the same task after it, with its arms too.
    expect(await arms.count()).toBeGreaterThanOrEqual(ARMS.length)
    expect((await arms.count()) % ARMS.length).toBe(0)
    // Side by side: the second arm starts to the right of the first, at the same height.
    const [first, second] = [await arms.nth(0).boundingBox(), await arms.nth(1).boundingBox()]
    expect(second!.x).toBeGreaterThan(first!.x + first!.width - 1)
    expect(Math.abs(second!.y - first!.y)).toBeLessThan(2)

    for (const arm of ARMS) {
      const column = page.locator(`[data-arm="${arm}"]`).first()
      await expect(column.getByRole('heading', { level: 3, name: ARM_LABELS[arm] })).toBeVisible()
      const stored = runs.filter((run) => run.task === task && run.arm === arm)
      await expect(column.locator('[data-run]')).toHaveCount(stored.length)

      for (const run of stored) {
        const card = runCard(page, `${HEADLINE}/${task}/${arm}/${run.n}`)
        await expect(card.getByRole('heading', { level: 4, name: `Run ${run.n}` })).toBeVisible()
        await expect(card.locator('[data-verdict]')).toHaveText(run.score!.passedAll ? 'Passed every check' : 'Did not pass every check')
        await expect(card.locator('[data-outcome]')).toContainText(run.record.outcome)
        await expect(card.locator('[data-outcome]')).toContainText(`${run.record.turns} turns`)
        // Each check by its name, and how it went in words.
        for (const check of CHECKS) await expect(card.locator(`[data-check="${check}"]`)).toHaveText(`${CHECK_LABELS[check]}${STATUS_WORDS[run.score!.checks[check].status]}`)

        const failed = run.score!.acceptance.filter((check) => check.status === 'fail')
        if (failed.length > 0) for (const check of failed) await expect(card.locator('[data-failed-acceptance]')).toContainText(`(${check.id})`)
        else await expect(card.locator('[data-failed-acceptance]')).toHaveCount(0)

        const findings = CHECKS.flatMap((check) => run.score!.checks[check].findings)
        if (findings.length > 0) {
          await card.locator('[data-findings] summary').click()
          for (const finding of findings) await expect(card.locator('[data-findings]')).toContainText(finding.what.replace(/\s+/g, ' ').trim().slice(0, 60))
        } else await expect(card.locator('[data-findings]')).toHaveCount(0)

        // The source, to the letter, in a part that is closed until it is asked for.
        const source = card.locator('[data-source]')
        await expect(source.locator('pre').first()).toBeHidden()
        await source.locator('summary').click()
        const files = filesOf(run)
        await expect(source.locator('pre')).toHaveCount(files.length)
        for (const [index, file] of files.entries()) {
          await expect(source).toContainText(file.path)
          expect(await source.locator('pre').nth(index).textContent()).toBe(file.source)
        }

        // The screen, in a frame that may run scripts and nothing else.
        const frame = card.locator('iframe')
        await expect(frame).toHaveAttribute('sandbox', 'allow-scripts')
        await expect(frame).toHaveAttribute('loading', 'lazy')
        await expect(frame).toHaveAttribute('lang', 'nb')
        expect((await frame.getAttribute('title'))!.length).toBeGreaterThan(10)
        expect(await frame.getAttribute('src')).toMatch(new RegExp(`^/runs/${HEADLINE}/${task}/${arm}/${run.n}/${task}/\\?scenario=`))
        await frame.scrollIntoViewIfNeeded()
        await expect(frame.contentFrame().getByRole('heading', { level: 1 })).toBeVisible()
        await expect(card.locator('[data-no-frame]')).toHaveCount(0)
      }
    }
    await expect(page.locator('iframe[sandbox*="allow-same-origin"]')).toHaveCount(0)
    await expect(page.locator('iframe:not([sandbox])')).toHaveCount(0)
  })
}

test('a frame has a link for each scenario of its task, and the link shows the screen in that scenario', async ({ page }) => {
  // The task the harness is tried on has a scenario that can be told from the other at a glance: the switch is on.
  const trial = TRIALS.find((name) => manifestOf(name).superseded === undefined)!
  const { scenarios } = (await import('../../../evals/tasks/smoke/acceptance.ts')) as { scenarios: { id: string }[] }
  await open(page, '/evals/smoke')
  const card = runCard(page, `${trial}/smoke/agent-layer/1`)
  const frame = card.locator('iframe')
  await frame.scrollIntoViewIfNeeded()
  const screen = frame.contentFrame()
  const name = await frame.getAttribute('name')

  const links = card.locator('.run-frame__scenarios a')
  await expect(links).toHaveText(scenarios.map((scenario) => scenario.id))
  for (const scenario of scenarios) {
    const link = links.filter({ hasText: new RegExp(`^${scenario.id}$`) })
    await expect(link).toHaveAttribute('href', `/runs/${trial}/smoke/agent-layer/1/smoke/?scenario=${scenario.id}`)
    await expect(link).toHaveAttribute('target', name!)
  }
  await expect(links.first()).toHaveAttribute('aria-current', 'true')

  await expect(screen.getByRole('heading', { level: 1, name: 'Varsler' })).toBeVisible()
  await expect(screen.getByRole('switch')).not.toBeChecked()
  await links.filter({ hasText: /^on$/ }).click()
  await expect(screen.getByRole('switch')).toBeChecked()
  await expect(links.filter({ hasText: /^on$/ })).toHaveAttribute('aria-current', 'true')
  await expect(links.first()).not.toHaveAttribute('aria-current')
  // The screen works in its frame: it can be used, and answers.
  await screen.getByRole('switch').click()
  await expect(screen.getByRole('switch')).not.toBeChecked()
  await expect(screen.getByText('Innstillingen er lagret')).toBeVisible()
})

test('what is in a frame can reach nothing of the site: not the page around it, and no storage', async ({ page }) => {
  const trial = TRIALS.find((name) => manifestOf(name).superseded === undefined)!
  await open(page, '/evals/smoke')
  await page.evaluate(() => localStorage.setItem('varde-theme', 'dark'))
  const frame = runCard(page, `${trial}/smoke/baseline/1`).locator('iframe')
  await frame.scrollIntoViewIfNeeded()
  await expect(frame.contentFrame().locator('h1')).toBeVisible()
  const inside = page.frames().find((candidate) => candidate.url().includes(`/runs/${trial}/smoke/baseline/1/`))!
  const reached = await inside.evaluate(() => {
    const tried = (read: () => unknown): string => {
      try {
        return `reached: ${String(read())}`
      } catch (error) {
        return (error as Error).name
      }
    }
    return {
      origin: window.origin,
      page: tried(() => window.parent.document.title),
      storage: tried(() => window.localStorage.getItem('varde-theme')),
      cookie: tried(() => document.cookie),
    }
  })
  expect(reached).toEqual({ origin: 'null', page: 'SecurityError', storage: 'SecurityError', cookie: 'SecurityError' })
})

test('the frame can be passed with the keyboard: a link before it moves focus to after it', async ({ page }) => {
  const trial = TRIALS.find((name) => manifestOf(name).superseded === undefined)!
  await open(page, '/evals/smoke')
  const card = runCard(page, `${trial}/smoke/baseline/1`)
  const skip = card.getByRole('link', { name: 'Skip past the screen' })
  await skip.focus()
  await page.keyboard.press('Enter')
  const after = card.locator('.run-frame__after')
  await expect(after).toBeFocused()
  // After the frame in the page, so the next stop is past the screen and everything in it.
  expect(await after.evaluate((element) => Boolean(element.compareDocumentPosition(element.parentElement!.querySelector('iframe')!) & Node.DOCUMENT_POSITION_PRECEDING))).toBe(true)
})

test('a run with no screen says how it ended and why there is none, and has no frame: the runs of a superseded round', async ({ page }) => {
  const superseded = ROUND_NAMES.filter((name) => manifestOf(name).superseded !== undefined)
  expect(superseded.length).toBeGreaterThan(0)
  for (const name of superseded) {
    const manifest = manifestOf(name)
    const task = manifest.tasks[0]!
    await open(page, `/evals/${task}`)
    const section = page.locator('section').filter({ has: page.locator(`[data-round="${name}"]`) })
    await expect(section.getByRole('heading', { level: 2 })).toContainText('(superseded)')
    await expect(section.locator('[data-superseded]')).toContainText(manifest.superseded!.reason)
    // The page is of one task, and holds the runs of that task.
    for (const run of runsOf(name).filter((stored) => stored.task === task)) {
      const card = runCard(page, `${name}/${run.task}/${run.arm}/${run.n}`)
      await expect(card.locator('[data-outcome]')).toContainText(run.record.outcome)
      if (run.score === undefined) await expect(card.locator('[data-verdict]')).toHaveText('Not scored')
      await expect(card.locator('iframe')).toHaveCount(0)
      await expect(card.locator('[data-no-frame]')).toContainText('No screen to show')
      await expect(card.locator('[data-no-frame]')).toContainText(run.score === undefined ? 'was not scored' : 'superseded')
    }
    // A round that counts comes before one that was set aside.
    const order = await page.locator('[data-round]').evaluateAll((elements) => elements.map((element) => element.getAttribute('data-round')))
    expect(order.at(-1)).toBe(name)
  }
})

test('/evals/feedback-loop shows every run of the round that failed, from its score, and says which the loop reads', async ({ page }) => {
  await open(page, '/evals/feedback-loop')
  const failed = runs.filter((run) => run.score?.passedAll !== true && run.record.outcome !== 'infra_error')
  const read = failed.filter((run) => run.arm === 'agent-layer' && splits[run.task] === 'dev')
  const dev = scores.arms['agent-layer'].dev.passedAll

  const found = page.locator('[data-found]')
  await expect(found.first()).toContainText(`the agent-layer arm passed every check in ${countOf(dev)} runs on the development tasks`)
  const said = (await found.allInnerTexts()).join(' ')
  // Nothing is said to have been changed, or not changed, that the scores do not say.
  expect(said.includes('no change was made to the agent layer')).toBe(read.length === 0)
  expect(said.includes('No second round was run')).toBe(read.length === 0 && ROUND_NAMES.filter((name) => manifestOf(name).superseded === undefined && !TRIALS.includes(name)).length === 1)

  const table = page.getByRole('table', { name: 'The runs that failed' })
  await expect(table.locator('tbody tr')).toHaveCount(failed.length)
  const rows = await table.locator('tbody tr').all()
  const SPLITS = { dev: 'Development', 'held-out': 'Held out', harness: 'Harness trial' }
  for (const [index, run] of failed.entries()) {
    const row = rows[index]!
    await expect(row.getByRole('rowheader')).toHaveText(titleOf(run.task))
    await expect(row.getByRole('rowheader').getByRole('link')).toHaveAttribute('href', `/evals/${run.task}`)
    const cells = row.getByRole('cell')
    await expect(cells.nth(0)).toHaveText(SPLITS[splits[run.task]!])
    await expect(cells.nth(1)).toHaveText(ARM_LABELS[run.arm])
    await expect(cells.nth(2)).toHaveText(String(run.n))
    await expect(cells.nth(3)).toHaveText(CHECKS.filter((check) => run.score!.checks[check].status !== 'pass').map((check) => CHECK_LABELS[check]).join(', '))
    await expect(cells.nth(4).getByRole('listitem')).toHaveCount(run.score!.acceptance.filter((check) => check.status === 'fail').length)
    await expect(cells.nth(5)).toHaveText(read.includes(run) ? 'Yes' : 'No')
  }
  // No second set of numbers stands beside the first: there is one round, and it is not compared with another.
  await expect(page.locator('main')).not.toContainText(/before and after/i)
})

test('/evals/feedback-loop holds the write-up as it is in the repository, or says that it is not there', async ({ page }) => {
  await open(page, '/evals/feedback-loop')
  const main = page.locator('main')
  if (!existsSync(WRITE_UP)) {
    await expect(page.locator('[data-no-write-up]')).toContainText('docs/feedback-loop/README.md')
    return
  }
  const text = readFileSync(WRITE_UP, 'utf8')
  const plain = (line: string): string => line.replace(/\*\*|`/g, '').replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '$1').replace(/\s+/g, ' ').trim()
  for (const [, heading] of text.matchAll(/^#{1,2} (.+)$/gm)) await expect(main.getByRole('heading', { level: 2, name: plain(heading!), exact: true })).toBeVisible()
  // Every paragraph and every item of a list, word for word.
  const lines = text.split('\n').filter((line) => line.trim() !== '' && !/^(#|\||```)/.test(line.trim()))
  expect(lines.length).toBeGreaterThan(0)
  const shown = (await main.innerText()).replace(/\s+/g, ' ')
  for (const line of lines) expect(shown, line).toContain(plain(line.replace(/^\s*(?:[-*]|\d+[.)])\s+/, '')))
  // Every cell of every table.
  for (const row of text.split('\n').filter((line) => line.trim().startsWith('|') && !/^\s*\|[\s:|-]+\|\s*$/.test(line)))
    for (const cell of row.trim().replace(/^\||\|$/g, '').split('|')) if (cell.trim() !== '') expect(shown, row).toContain(plain(cell))
})
