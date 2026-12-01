<script setup lang="ts">
// What the feedback loop found. The rule was fixed before any round: the loop reads the runs of
// the agent-layer arm on the development tasks that failed, and nothing else. This page shows
// every run of the round that failed, read from its `score.json`, says which of them the loop
// reads, and then holds the write-up as it is written in `docs/feedback-loop/README.md`.
import type { RunView } from '~/data/rounds'

const siteUrl = useSiteUrl()
const { data, error } = await useFeedbackLoop()
if (error.value) throw createError({ statusCode: 500, statusMessage: `The eval rounds could not be read: ${error.value.message}`, fatal: true })

const rounds = computed(() => data.value?.rounds ?? [])
const round = computed(() => headlineRound(rounds.value))
const label = computed(() => (round.value ? roundLabel(round.value.name) : 'the round'))
const titles = computed(() => new Map((data.value?.tasks ?? []).map((task) => [task.id, task.title])))

/** Whether the loop reads a run: one of the agent-layer arm, on a development task. */
const isRead = (run: RunView): boolean => run.arm === 'agent-layer' && run.split === 'dev'

const failed = computed(() => (round.value ? failedRuns(round.value) : []))
const read = computed(() => failed.value.filter(isRead))
/** The runs of the round that are not superseded and not a trial: a second round would be one more. */
const roundsOfTheEval = computed(() => rounds.value.filter((stored) => !stored.harness && stored.superseded === undefined))

/** What the round holds for the loop, in sentences made from its scores. */
const found = computed(() => {
  const scores = round.value?.scores
  if (!scores) return []
  const dev = scores.arms['agent-layer'].dev.passedAll
  const sentences = [`In ${label.value}, the agent-layer arm passed every check in ${countOf(dev)} runs on the development tasks.`]
  if (read.value.length === 0) {
    sentences.push('So the loop had no failure to read, and no change was made to the agent layer from it.')
    if (roundsOfTheEval.value.length === 1) sentences.push('No second round was run: with nothing changed, there was nothing new to measure.')
  } else {
    sentences.push(`The loop reads the ${read.value.length === 1 ? 'one run' : `${read.value.length} runs`} marked below.`)
  }
  return sentences
})

const rows = computed(() =>
  failed.value.map((run) => ({
    id: `${run.task}/${run.arm}/${run.n}`,
    task: run.task,
    title: titles.value.get(run.task) ?? run.task,
    split: SPLIT_LABELS[run.split],
    arm: ARM_LABELS[run.arm],
    n: run.n,
    checks: run.outcome === 'refused' ? ['The model declined the task'] : CHECK_IDS.filter((check) => run.score?.checks[check].status !== 'pass').map((check) => CHECK_LABELS[check]),
    acceptance: run.score?.acceptance.filter((check) => check.status === 'fail') ?? [],
    read: isRead(run) ? 'Yes' : 'No',
  })),
)

const COLUMNS = [
  { key: 'title', label: 'Task' },
  { key: 'split', label: 'Split' },
  { key: 'arm', label: 'Arm' },
  { key: 'n', label: 'Run' },
  { key: 'checks', label: 'Checks that failed' },
  { key: 'acceptance', label: 'What the screen did not do' },
  { key: 'read', label: 'Read by the loop' },
]

const writeUp = computed(() => (data.value?.writeUp ? parseWriteUp(data.value.writeUp) : undefined))
</script>

<template>
  <SiteShell
    title="The feedback loop"
    lead="After a round, the failures of the agent-layer arm on the development tasks are read, grouped by cause, and answered with one general change to the agent layer, which is then measured. The held-out tasks are never read for this."
  >
    <PageSection :heading="`What ${label} left for the loop`">
      <VdText
        v-for="sentence in found"
        :key="sentence"
        data-found
      >
        {{ sentence }}
      </VdText>
      <VdText v-if="!round">
        No round of the eval is stored in this copy of the repository.
      </VdText>
    </PageSection>

    <PageSection
      v-if="round"
      :heading="`The runs that failed in ${label}`"
      wide
    >
      <div class="loop__measure">
        <VdText v-if="rows.length === 0">
          Every run of the round passed every check.
        </VdText>
        <VdText v-else>
          Every run of the round that did not pass every check, in both arms and on every task, from the score stored with each run. Only a run of the agent-layer arm on a development task is read by the loop.
        </VdText>
      </div>
      <DataTable
        v-if="rows.length > 0"
        caption="The runs that failed"
        :columns="COLUMNS"
        min-width="54rem"
        :rows="rows"
        :row-key="(row) => row.id"
      >
        <template #title="{ row }">
          <a
            :href="siteUrl(`/evals/${row.task}`)"
            lang="nb"
          >{{ row.title }}</a>
        </template>
        <template #split="{ row }">
          {{ row.split }}
        </template>
        <template #arm="{ row }">
          {{ row.arm }}
        </template>
        <template #n="{ row }">
          {{ row.n }}
        </template>
        <template #checks="{ row }">
          {{ row.checks.join(', ') }}
        </template>
        <template #acceptance="{ row }">
          <ul
            v-if="row.acceptance.length > 0"
            class="loop__list"
          >
            <li
              v-for="check in row.acceptance"
              :key="check.id"
            >
              {{ check.description }}
            </li>
          </ul>
        </template>
        <template #read="{ row }">
          {{ row.read }}
        </template>
      </DataTable>
    </PageSection>

    <template v-if="writeUp">
      <PageSection :heading="writeUp.title ?? 'The write-up'">
        <VdText
          size="s"
          tone="subtle"
        >
          <InlineText text="The write-up, as it is in `docs/feedback-loop/README.md` of the repository." />
        </VdText>
        <ProseBlocks
          :blocks="writeUp.intro"
          :table-caption="writeUp.title ?? 'The write-up'"
        />
      </PageSection>
      <PageSection
        v-for="section in writeUp.sections"
        :key="section.heading"
        :heading="section.heading"
        :wide="section.blocks.some((block) => block.type === 'table')"
        data-write-up-section
      >
        <template v-if="section.blocks.some((block) => block.type === 'table')">
          <template
            v-for="(block, index) in section.blocks"
            :key="index"
          >
            <ProseBlocks
              v-if="block.type === 'table'"
              :blocks="[block]"
              :table-caption="section.heading"
            />
            <div
              v-else
              class="loop__measure"
            >
              <ProseBlocks
                :blocks="[block]"
                :table-caption="section.heading"
              />
            </div>
          </template>
        </template>
        <ProseBlocks
          v-else
          :blocks="section.blocks"
          :table-caption="section.heading"
        />
      </PageSection>
    </template>
    <PageSection
      v-else
      heading="The write-up"
    >
      <VdText data-no-write-up>
        <InlineText text="The write-up of the loop, `docs/feedback-loop/README.md`, was not in the repository when this site was generated." />
      </VdText>
    </PageSection>
  </SiteShell>
</template>

<style scoped>
.loop__measure {
  max-inline-size: var(--vd-size-content-max);
}

/* A list in a cell of the table starts at the edge of the cell and is spaced by the cell. */
.loop__list {
  margin: 0;
  padding-inline-start: var(--vd-space-m);
}

.loop__list li:first-child {
  margin-block-start: 0;
}
</style>
