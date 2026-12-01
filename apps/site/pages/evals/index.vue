<script setup lang="ts">
// The eval results. Every number on this page is read from the stored rounds, `evals/runs`, when
// the site is generated: the shares, their counts and their intervals as `scores.json` holds
// them, and the turns, the time and the cost from the record of each run. A trial of the harness
// is listed at the end, apart from the round, and is part of no share.
import type { ArmId, CheckId, RoundView, SetId, TaskInfo } from '~/data/rounds'

const siteUrl = useSiteUrl()
const { data, error } = await useRounds()
if (error.value) throw createError({ statusCode: 500, statusMessage: `The eval rounds could not be read: ${error.value.message}`, fatal: true })

const rounds = computed(() => data.value?.rounds ?? [])
const round = computed(() => headlineRound(rounds.value))
const trials = computed(() => rounds.value.filter((stored) => stored.harness))
/** Rounds of the eval that were set aside: listed as such, and never in the headline. */
const setAside = computed(() => rounds.value.filter((stored) => !stored.harness && stored.superseded !== undefined))

const label = computed(() => (round.value ? roundLabel(round.value.name) : ''))

const ARM_COLUMNS = ARM_IDS.map((arm) => ({ key: arm, label: ARM_LABELS[arm] }))

/** The share of the runs that passed each check, and every check, by arm. */
const checkRows = computed(() => {
  const scores = round.value?.scores
  if (!scores) return []
  const of = (read: (arm: ArmId) => Parameters<typeof shareLine>[0]) => Object.fromEntries(ARM_IDS.map((arm) => [arm, shareLine(read(arm))])) as Record<ArmId, string>
  return [
    { id: 'every', label: 'Every check', ...of((arm) => scores.arms[arm].all.passedAll) },
    ...CHECK_IDS.map((id: CheckId) => ({ id, label: CHECK_LABELS[id], ...of((arm) => scores.arms[arm].all.checks[id]) })),
  ]
})

/** The share of the runs that passed every check, by the split of the tasks. */
const splitRows = computed(() => {
  const scores = round.value?.scores
  if (!scores) return []
  return SET_IDS.map((set: SetId) => ({
    id: set,
    label: SET_LABELS[set],
    baseline: shareLine(scores.arms.baseline[set].passedAll),
    'agent-layer': shareLine(scores.arms['agent-layer'][set].passedAll),
    overlap: scores.intervalsOverlap[set] ? 'Yes' : 'No',
  }))
})

/** How the work went, by arm. None of it is part of a share. */
const workRows = computed(() => {
  const work = round.value?.work
  if (!work) return []
  const row = (id: keyof RoundView['work'][ArmId], name: string, decimals: number) => ({
    id,
    label: name,
    baseline: statLine(work.baseline[id], decimals),
    'agent-layer': statLine(work['agent-layer'][id], decimals),
  })
  return [
    row('turns', 'Turns', 1),
    row('seconds', 'Seconds', 0),
    row('usd', 'Cost in USD, as the sessions reported it', 2),
    row('mcpCalls', 'Calls to the lookup tools', 1),
    row('skillCalls', 'Times the skill was loaded', 1),
  ]
})

/** Each task of the round, with how many of its runs passed every check in each arm. */
const taskRows = computed(() => {
  const stored = round.value
  if (!stored) return []
  const known = new Map((data.value?.tasks ?? []).map((task: TaskInfo) => [task.id, task]))
  const cell = (task: string, arm: ArmId): string => {
    const { passed, total } = passedOf(stored.runs.filter((run) => run.task === task && run.arm === arm))
    return total === 0 ? 'No run was counted' : `${passed} of ${total} runs passed every check`
  }
  return stored.tasks.map((id) => ({ id, title: known.get(id)?.title ?? id, split: SPLIT_LABELS[known.get(id)?.split ?? 'dev'], baseline: cell(id, 'baseline'), 'agent-layer': cell(id, 'agent-layer') }))
})

/** The runs of a trial, each in a line: its arm, how it ended, and whether it passed every check. */
function trialRuns(trial: RoundView): string[] {
  return trial.runs.map((run) => {
    const scored = run.score === undefined ? 'was not scored' : run.score.passedAll ? 'passed every check' : 'did not pass every check'
    return `${ARM_LABELS[run.arm]}, run ${run.n}: ${run.outcome === undefined ? 'not run' : `${OUTCOME_WORDS[run.outcome].toLowerCase()}, and ${scored}`}.`
  })
}

const settingOf = (stored: RoundView): string => `${stored.model}${stored.effort === undefined ? ', with no effort set' : ` at the effort ${stored.effort}`}`

/** How many tasks of the eval there are in each split, from the task list of the harness. */
const splitCount = (split: TaskInfo['split']): number => (data.value?.tasks ?? []).filter((task) => task.split === split).length

const MEASURED = computed(() => [
  'An agent is given the brief of one screen of a self-service application, in Norwegian, and builds it in a small Nuxt application. It is done with only the packages and their READMEs, and with the agent layer installed: the model, the brief, the limits and the tools are the same.',
  `What the agent wrote is stored, and scored by ${CHECK_IDS.length} checks that never look at how the screen was built: it type checks, it builds, the guardrails find nothing, axe finds no WCAG A or AA violation in either theme, and the screen does what the brief asks when it is driven with the keyboard. A run passes when all of them pass.`,
  `${splitCount('dev')} tasks are development tasks and ${splitCount('held-out')} are held out: nothing is tuned on what the held-out tasks show. Each share is given with its count of runs and a 95 % Wilson interval.`,
])
</script>

<template>
  <SiteShell
    title="Evals"
    lead="Whether a coding agent builds a correct screen with Varde, measured with the agent layer and without it."
  >
    <template v-if="round && round.scores">
      <PageSection
        :heading="`The result of ${label}`"
        wide
      >
        <ul class="evals__arms">
          <VdCard
            v-for="arm in ARM_IDS"
            :key="arm"
            as="li"
            surface="subtle"
            :heading="ARM_LABELS[arm]"
            :heading-level="3"
            :data-headline-arm="arm"
          >
            <VdStack gap="xs">
              <VdText
                size="l"
                weight="bold"
                data-count
              >
                {{ countOf(round.scores.arms[arm].all.passedAll) }} runs
              </VdText>
              <VdText>passed every check ({{ percent(round.scores.arms[arm].all.passedAll.share) }}).</VdText>
              <VdText
                size="s"
                tone="subtle"
                data-interval
              >
                95 % interval: {{ intervalOf(round.scores.arms[arm].all.passedAll) }}
              </VdText>
            </VdStack>
          </VdCard>
        </ul>
        <div class="evals__measure">
          <VdStack gap="s">
            <VdText data-overlap-sentence>
              {{ overlapSentence(round) }}
            </VdText>
            <VdText data-work-sentence>
              {{ workSentence(round) }}
            </VdText>
            <VdText
              size="s"
              tone="subtle"
              data-round-setting
            >
              {{ round.tasks.length }} tasks, {{ round.runsPerCell }} {{ round.runsPerCell === 1 ? 'run' : 'runs' }} of each in each arm, with {{ settingOf(round) }}, run on {{ round.date }}.
            </VdText>
            <VdAlert
              v-if="round.scores.excluded.length > 0"
              tone="warning"
              title="Runs that are in no share"
            >
              The harness or the API failed in {{ round.scores.excluded.length }} {{ round.scores.excluded.length === 1 ? 'run' : 'runs' }}, which {{ round.scores.excluded.length === 1 ? 'is' : 'are' }} left out of every share:
              {{ round.scores.excluded.map((run) => `${run.task}, ${ARM_LABELS[run.arm].toLowerCase()}, run ${run.n}`).join('; ') }}.
            </VdAlert>
          </VdStack>
        </div>
      </PageSection>

      <PageSection
        heading="Each check"
        wide
      >
        <DataTable
          caption="The share of runs that passed each check"
          :columns="[{ key: 'label', label: 'Check' }, ...ARM_COLUMNS]"
          :rows="checkRows"
          :row-key="(row) => row.id"
        >
          <template #label="{ row }">
            {{ row.label }}
          </template>
          <template #baseline="{ row }">
            {{ row.baseline }}
          </template>
          <template #agent-layer="{ row }">
            {{ row['agent-layer'] }}
          </template>
        </DataTable>
      </PageSection>

      <PageSection
        heading="Development and held-out tasks"
        wide
      >
        <DataTable
          caption="The share of runs that passed every check, by the split of the tasks"
          :columns="[{ key: 'label', label: 'Tasks' }, ...ARM_COLUMNS, { key: 'overlap', label: 'Intervals overlap' }]"
          :rows="splitRows"
          :row-key="(row) => row.id"
        >
          <template #label="{ row }">
            {{ row.label }}
          </template>
          <template #baseline="{ row }">
            {{ row.baseline }}
          </template>
          <template #agent-layer="{ row }">
            {{ row['agent-layer'] }}
          </template>
          <template #overlap="{ row }">
            {{ row.overlap }}
          </template>
        </DataTable>
      </PageSection>

      <PageSection
        heading="Turns, time and cost"
        wide
      >
        <DataTable
          caption="Turns, time and cost of a run, by arm"
          :columns="[{ key: 'label', label: 'Of one run' }, ...ARM_COLUMNS]"
          :rows="workRows"
          :row-key="(row) => row.id"
        >
          <template #label="{ row }">
            {{ row.label }}
          </template>
          <template #baseline="{ row }">
            {{ row.baseline }}
          </template>
          <template #agent-layer="{ row }">
            {{ row['agent-layer'] }}
          </template>
        </DataTable>
        <div class="evals__measure">
          <VdText
            size="s"
            tone="subtle"
          >
            These are part of no share, and no test of the difference was made: they are what the runs of this round took. The cost is the estimate each session gave of itself, and no invoice.
          </VdText>
        </div>
      </PageSection>

      <PageSection
        heading="The tasks"
        wide
      >
        <DataTable
          caption="The tasks of the round"
          :columns="[{ key: 'title', label: 'Task' }, { key: 'split', label: 'Split' }, ...ARM_COLUMNS]"
          :rows="taskRows"
          :row-key="(row) => row.id"
        >
          <template #title="{ row }">
            <a
              :href="siteUrl(`/evals/${row.id}`)"
              lang="nb"
              :data-task-link="row.id"
            >{{ row.title }}</a>
          </template>
          <template #split="{ row }">
            {{ row.split }}
          </template>
          <template #baseline="{ row }">
            {{ row.baseline }}
          </template>
          <template #agent-layer="{ row }">
            {{ row['agent-layer'] }}
          </template>
        </DataTable>
        <div class="evals__measure">
          <VdText>
            Each task has a page with the screen every run built, its checks and its source.
          </VdText>
        </div>
      </PageSection>
    </template>
    <PageSection
      v-else
      heading="Results"
    >
      <VdAlert
        tone="info"
        title="No round is stored"
      >
        No round of the eval that is scored and not superseded is stored in this copy of the repository, so there is no result to show.
      </VdAlert>
    </PageSection>

    <PageSection heading="How it was measured">
      <VdText
        v-for="sentence in MEASURED"
        :key="sentence"
      >
        {{ sentence }}
      </VdText>
      <VdText>
        <InlineText text="The whole method, with its limits, is in `evals/README.md` of the repository." />
      </VdText>
    </PageSection>

    <PageSection heading="The feedback loop">
      <VdText>
        After a round, the failures of the agent-layer arm on the development tasks are read, and one general change is made to the agent layer and measured.
        <a :href="siteUrl('/evals/feedback-loop')">What the loop found after {{ label || 'the round' }}</a>.
      </VdText>
    </PageSection>

    <PageSection
      v-if="trials.length > 0 || setAside.length > 0"
      heading="Trials of the harness, and rounds that were set aside"
    >
      <VdText>
        <InlineText text="Before a round, the harness is tried from brief to score on its smallest task, `smoke`, once in each arm. A trial is no round of the eval: it is in no share on this page." />
        {{ ' ' }}
        <a :href="siteUrl('/evals/smoke')">The screens of the trials</a>.
      </VdText>
      <VdStack
        as="ul"
        gap="m"
      >
        <VdCard
          v-for="trial in [...trials, ...setAside]"
          :key="trial.name"
          as="li"
          :heading="`${roundLabel(trial.name)}${trial.superseded ? ' (superseded)' : ''}`"
          :heading-level="3"
          :data-trial="trial.name"
        >
          <VdStack gap="s">
            <VdText
              size="s"
              tone="subtle"
            >
              Run on {{ trial.date }}, with {{ settingOf(trial) }}.
            </VdText>
            <VdText
              v-if="trial.superseded"
              data-superseded
            >
              <strong>Superseded on {{ trial.superseded.date }}.</strong> {{ trial.superseded.reason }}
            </VdText>
            <BulletList :items="trialRuns(trial)" />
          </VdStack>
        </VdCard>
      </VdStack>
    </PageSection>
  </SiteShell>
</template>

<style scoped>
.evals__measure {
  max-inline-size: var(--vd-size-content-max);
}

/* The two arms side by side, and one under the other where there is not room for both. */
.evals__arms {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
  gap: var(--vd-space-m);
  max-inline-size: var(--vd-size-content-max);
  margin: 0;
  padding: 0;
  list-style: none;
}

.evals__arms > * {
  margin: 0;
}
</style>
