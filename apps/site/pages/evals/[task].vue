<script setup lang="ts">
// One task of the eval: what the brief asks, and what every run of it built, the two arms side by
// side. Every round that has the task is here, the round the results are read from first, and a
// round that was set aside is marked as that.
import type { ArmId, RoundView } from '~/data/rounds'

const route = useRoute()
const id = String(route.params.task)
const { data, error } = await useTaskRuns(id)
if (error.value) throw createError({ statusCode: 500, statusMessage: `The runs of the task "${id}" could not be read: ${error.value.message}`, fatal: true })
if (!data.value) throw createError({ statusCode: 404, statusMessage: `No stored round has the task "${id}".`, fatal: true })

const task = computed(() => data.value!.task)

/** The rounds that count first, the newest of them first, and the ones that were set aside after them. */
const rounds = computed(() =>
  [...data.value!.rounds].sort((a, b) => Number(a.superseded !== undefined) - Number(b.superseded !== undefined) || (a.date < b.date ? 1 : a.date > b.date ? -1 : a.name < b.name ? 1 : -1)),
)

const runsOf = (round: RoundView, arm: ArmId) => round.runs.filter((run) => run.arm === arm)

const KIND = { dev: 'a development task', 'held-out': 'a held-out task', harness: 'the task the harness is tried on, which is no task of the eval' }
const lead = computed(() => `The task \`${task.value.id}\`, ${KIND[task.value.split]}: what the brief asks of the screen, and what each run built.`)

const settingOf = (round: RoundView): string => `${round.model}${round.effort === undefined ? ', with no effort set' : ` at the effort ${round.effort}`}`
</script>

<template>
  <SiteShell
    :title="task.title"
    title-lang="nb"
    :lead="lead"
  >
    <PageSection heading="What the screen has to do">
      <VdText>
        <InlineText :text="`The brief is in Norwegian, in \`evals/tasks/${task.id}/brief.md\`. These are its acceptance checks: what the screen has to show and do, driven with the keyboard, whichever way it is built.`" />
      </VdText>
      <ul class="task__list">
        <li
          v-for="check in task.acceptance"
          :key="check.id"
        >
          {{ check.description }}
        </li>
      </ul>
      <VdText>
        The screen is shown in {{ task.scenarios.length === 1 ? 'one scenario' : `${task.scenarios.length} scenarios` }}, each a state of the data behind it:
      </VdText>
      <ul class="task__list">
        <li
          v-for="scenario in task.scenarios"
          :key="scenario.id"
        >
          <code class="task__code">{{ scenario.id }}</code>: {{ scenario.description }}
        </li>
      </ul>
    </PageSection>

    <PageSection
      v-for="round in rounds"
      :key="round.name"
      :heading="`${roundLabel(round.name).replace(/^./, (first) => first.toUpperCase())}${round.superseded ? ' (superseded)' : ''}`"
      wide
    >
      <div
        class="task__measure"
        :data-round="round.name"
      >
        <VdStack gap="s">
          <VdText
            size="s"
            tone="subtle"
          >
            Run on {{ round.date }}, with {{ settingOf(round) }}.
          </VdText>
          <VdAlert
            v-if="round.superseded"
            tone="warning"
            :title="`Superseded on ${round.superseded.date}`"
            data-superseded
          >
            {{ round.superseded.reason }} This round is in no result.
          </VdAlert>
        </VdStack>
      </div>
      <div class="task__arms">
        <section
          v-for="arm in ARM_IDS"
          :key="arm"
          class="task__arm"
          :data-arm="arm"
          :aria-label="`${ARM_LABELS[arm]}, ${roundLabel(round.name)}`"
        >
          <VdStack gap="m">
            <VdHeading :level="3">
              {{ ARM_LABELS[arm] }}
            </VdHeading>
            <EvalRun
              v-for="run in runsOf(round, arm)"
              :key="run.n"
              :run="run"
              :task="task"
              :heading-level="4"
            />
          </VdStack>
        </section>
      </div>
    </PageSection>

    <PageSection heading="More">
      <VdText>
        <NuxtLink to="/evals">
          The results of the round
        </NuxtLink>
      </VdText>
    </PageSection>
  </SiteShell>
</template>

<style scoped>
.task__measure {
  max-inline-size: var(--vd-size-content-max);
}

.task__list {
  margin: 0;
}

.task__code {
  font-family: ui-monospace, monospace;
  font-size: inherit;
  overflow-wrap: anywhere;
}

/* The two arms side by side, and one under the other where a screen would be too narrow to use. */
.task__arms {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
  gap: var(--vd-space-xl);
  align-items: start;
}

.task__arm {
  min-inline-size: 0;
}
</style>
