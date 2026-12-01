<script setup lang="ts">
// One run of a task in one arm: how it ended, the five checks, what the checks found, the screen
// it built in a frame, and the files it wrote. A run that left no screen says how it ended and
// what went wrong, and has no frame.
import type { RunView, TaskInfo } from '~/data/rounds'

const props = defineProps<{
  run: RunView
  task: TaskInfo
  /** The level of the heading of the run, under the heading of its arm. */
  headingLevel: 3 | 4 | 5
}>()

const verdict = computed(() => {
  if (!props.run.stored) return { text: 'Not run', tone: 'subtle' as const }
  if (props.run.outcome === 'infra_error') return { text: 'Not counted: the harness failed', tone: 'subtle' as const }
  if (props.run.outcome === 'refused') return { text: 'Did not pass: the model declined the task', tone: 'danger' as const }
  if (props.run.score === undefined) return { text: 'Not scored', tone: 'subtle' as const }
  return props.run.score.passedAll ? { text: 'Passed every check', tone: 'success' as const } : { text: 'Did not pass every check', tone: 'danger' as const }
})

/** How the work of the run went, in one line. The cost is what the session itself reported. */
const work = computed(() => {
  const { turns, durationMs, costUsd, mcpCalls = 0, skillCalls = 0 } = props.run
  if (turns === undefined || durationMs === undefined || costUsd === undefined) return ''
  const parts = [`${turns} turns`, `${numberOf(durationMs / 1000, 0)} seconds`, `${numberOf(costUsd, 2)} USD as the session reported it`]
  if (mcpCalls > 0) parts.push(`${mcpCalls} calls to the lookup tools`)
  if (skillCalls > 0) parts.push(`the skill loaded ${skillCalls === 1 ? 'once' : `${skillCalls} times`}`)
  return `${parts.join(', ')}.`
})

const failedAcceptance = computed(() => props.run.score?.acceptance.filter((check) => check.status === 'fail') ?? [])

/** What the checks that did not pass found, each under the name of its check. */
const findings = computed(() =>
  CHECK_IDS.flatMap((id) => {
    const result = props.run.score?.checks[id]
    return result === undefined || result.findings.length === 0 ? [] : [{ id, label: CHECK_LABELS[id], findings: result.findings }]
  }),
)

const armLabel = computed(() => ARM_LABELS[props.run.arm].toLowerCase())
</script>

<template>
  <VdCard
    as="article"
    :heading="`Run ${run.n}`"
    :heading-level="headingLevel"
    :data-run="`${run.round}/${run.task}/${run.arm}/${run.n}`"
  >
    <VdStack gap="m">
      <VdStack gap="xs">
        <VdText
          weight="medium"
          :tone="verdict.tone"
          data-verdict
        >
          {{ verdict.text }}
        </VdText>
        <VdText
          v-if="run.outcome"
          size="s"
          tone="subtle"
          data-outcome
        >
          Outcome: {{ OUTCOME_WORDS[run.outcome] }} (<code class="run__code">{{ run.outcome }}</code>). {{ work }}
        </VdText>
      </VdStack>

      <ul
        v-if="run.score"
        class="run__checks"
        aria-label="The five checks"
      >
        <li
          v-for="id in CHECK_IDS"
          :key="id"
          :data-check="id"
        >
          <span>{{ CHECK_LABELS[id] }}</span>
          <span class="run__status">{{ STATUS_WORDS[run.score.checks[id].status] }}</span>
        </li>
      </ul>

      <VdStack
        v-if="failedAcceptance.length > 0"
        gap="xs"
        data-failed-acceptance
      >
        <VdText weight="medium">
          What the screen did not do
        </VdText>
        <ul class="run__list">
          <li
            v-for="check in failedAcceptance"
            :key="check.id"
          >
            {{ check.description }} <span class="run__id">(<code class="run__code">{{ check.id }}</code>)</span>
          </li>
        </ul>
      </VdStack>

      <details
        v-if="findings.length > 0"
        class="run__details"
        data-findings
      >
        <summary>What the checks reported</summary>
        <VdStack gap="s">
          <VdStack
            v-for="group in findings"
            :key="group.id"
            gap="xs"
          >
            <VdText
              size="s"
              weight="medium"
            >
              {{ group.label }}
            </VdText>
            <ul class="run__list run__list--findings">
              <li
                v-for="(finding, index) in group.findings"
                :key="index"
              >
                <code class="run__code">{{ finding.where }}</code>: {{ finding.what }}
              </li>
            </ul>
          </VdStack>
        </VdStack>
      </details>

      <RunFrame
        v-if="run.frame"
        :src="run.frame"
        :title="`The screen run ${run.n} built ${armLabel}: ${task.title}`"
        :scenarios="task.scenarios"
      />
      <VdAlert
        v-else
        tone="info"
        title="No screen to show"
        data-no-frame
      >
        <InlineText :text="run.noFrame ?? ''" />
      </VdAlert>

      <details
        v-if="run.files && run.files.length > 0"
        class="run__details"
        data-source
      >
        <summary>Source: {{ run.files.length === 1 ? 'the file' : `the ${run.files.length} files` }} the agent wrote</summary>
        <VdStack gap="m">
          <VdStack
            v-for="file in run.files"
            :key="file.path"
            gap="xs"
          >
            <VdText
              size="s"
              weight="medium"
            >
              <code class="run__code">{{ file.path }}</code>
            </VdText>
            <CodeBlock
              :code="file.source"
              :label="`Source of ${file.path}, run ${run.n} ${armLabel}`"
            />
          </VdStack>
        </VdStack>
      </details>
    </VdStack>
  </VdCard>
</template>

<style scoped>
/* Code is set in the monospaced typeface of the system: see `InlineText.vue`. */
.run__code {
  font-family: ui-monospace, monospace;
  font-size: inherit;
  overflow-wrap: anywhere;
}

/* Each check on a line of its own: its name, and how it went, in words. */
.run__checks {
  display: grid;
  margin: 0;
  padding: 0;
  list-style: none;
}

.run__checks li {
  display: flex;
  justify-content: space-between;
  gap: var(--vd-space-m);
  margin: 0;
  padding-block: var(--vd-space-xs);
  border-block-end: var(--vd-border-width-default) solid var(--vd-color-border-default);
}

.run__status {
  font-weight: var(--vd-font-weight-medium);
  white-space: nowrap;
}

.run__list {
  margin: 0;
}

.run__list--findings {
  font-size: var(--vd-font-size-s);
  overflow-wrap: anywhere;
}

.run__id {
  color: var(--vd-color-text-subtle);
  font-size: var(--vd-font-size-s);
}

.run__details summary {
  color: var(--vd-color-text-action);
  font-weight: var(--vd-font-weight-medium);
  cursor: pointer;
}

.run__details[open] summary {
  margin-block-end: var(--vd-space-s);
}
</style>
