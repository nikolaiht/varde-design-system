# Varde: a design system that coding agents can use, and a measurement of whether they do

<!-- screenshot -->
![One task followed through: the guidance and the check an agent is given, the screen it built, and the five checks that scored it, with the result of the round for both arms underneath](docs/screenshot.png)

Coding agents build more and more of the screens that product teams ship, and an agent does not know a team's design system: it reaches for raw HTML, invents colours, or uses a component in a way its author did not intend. This repository is a small design system with a layer made for agents, and an eval that had an agent build ten screens with and without that layer.

**Result: runs with the agent layer took a median of <!-- n:round-2/runs:agent-layer.seconds.median -->56<!-- /n --> seconds against <!-- n:round-2/runs:baseline.seconds.median -->95<!-- /n --> without it, and passed every check as often: <!-- n:round-2/scores:arms.agent-layer.all.passedAll.passed -->18<!-- /n --> of <!-- n:round-2/scores:arms.agent-layer.all.passedAll.total -->20<!-- /n --> runs with it and <!-- n:round-2/scores:arms.baseline.all.passedAll.passed -->18<!-- /n --> of <!-- n:round-2/scores:arms.baseline.all.passedAll.total -->20<!-- /n --> without.** How long a run took was recorded for every run but was not a question asked beforehand, so read it as an observation. The agent layer did not make screens more often correct with this model. The same comparison was run twice, and the first time gave <!-- n:round-1/scores:arms.agent-layer.all.passedAll.passed -->17<!-- /n --> of <!-- n:round-1/scores:arms.agent-layer.all.passedAll.total -->20<!-- /n --> in both arms. The sample is small, and the section [Results](#results) says what it can carry.

**Live site: [varde-design-system.vercel.app](https://varde-design-system.vercel.app)** · [![CI](https://github.com/nikolaiht/varde-design-system/actions/workflows/ci.yml/badge.svg)](https://github.com/nikolaiht/varde-design-system/actions/workflows/ci.yml)

## What this is, and is not

Varde is a made-up Norwegian mobile operator. Its design system is real code: tokens, eleven Vue components, an agent layer, and an eval harness with stored runs that anyone can score again.

It is a demonstration of a way of working: one engineer directing coding agents through a spec, plans, reviews and tests, with the measurement built in from the start. It is not a product, not a complete design system, and not a benchmark of models. It resembles no existing company's design system: the name, colours, typeface and components are its own.

It is built in Vue 3 and Nuxt, the stack a large Norwegian operator's public site runs on.

## Run it

Node 22.22 or later and pnpm 10. No API key is needed for anything below.

```sh
make demo     # install, build, render the stored runs, build the site, serve it
make verify   # everything CI runs
```

Running new agent sessions (`pnpm --filter @varde/evals evals round …`) does need a key, in a git-ignored `.env`. Nothing else reads it.

## What is in here

| Path | What |
|---|---|
| `packages/tokens` | Semantic design tokens as CSS custom properties, light and dark |
| `packages/vue` | Eleven components on native HTML elements, a Nuxt module, a README for people |
| `packages/agent` | The agent layer: a registry of structured metadata for every component, an `AGENTS.md` section and a skill, an MCP server and a command line with four lookups, and guardrail lint rules whose messages are written for an agent |
| `evals` | Ten screen-building tasks with briefs in Norwegian, acceptance checks written before any run, a runner that starts each agent session in a sandbox, a scorer, and every stored run |
| `apps/site` | The documentation site, built with Varde, with every run's screen and source |
| `docs/rfc` | The reasoning: [RFC 0001](docs/rfc/0001-agent-ready-design-system.md) |

## How it was measured

An agent (`claude-opus-5-5`, effort `medium`, through the Claude Agent SDK) was given a Nuxt application and a brief, and built the screen. Two arms:

- **baseline**: `@varde/vue` and `@varde/tokens` installed, with their types and the READMEs written for people. The README states the principle: build from Varde components and tokens.
- **agent-layer**: the same, plus `@varde/agent` installed by `varde init`: instructions, a skill, the lookup tools and the `varde check` command.

Each run is scored by five deterministic checks: it type checks, it builds, `varde check` finds nothing, axe finds no WCAG A or AA violation in any state of the screen in either theme, and it meets the acceptance checks of the brief, which drive the screen with the keyboard and the pointer. The acceptance checks look for roles and names, not for Varde components, so a correct screen built from raw HTML passes them and fails only `guardrails`.

Seven tasks are for development, and three are held out. The tasks, the checks, the split and both arms were frozen as a hash chain (`evals/freeze.json`) before any agent ran. Every run's files are in `evals/runs/`, and `make evals-check`, which CI is set up to run, scores them again and fails if the numbers differ.

## Results

Round 2: ten tasks, two arms, two runs of each, on 2026-12-01. It is the round that counts. Round 1 was the same comparison and is kept as superseded, because a message it gave agents was wrong: see [Limits](#limits).

| | baseline | agent-layer |
|---|---|---|
| Passed every check, all tasks | <!-- n:round-2/scores:arms.baseline.all.passedAll.passed -->18<!-- /n --> of <!-- n:round-2/scores:arms.baseline.all.passedAll.total -->20<!-- /n --> | <!-- n:round-2/scores:arms.agent-layer.all.passedAll.passed -->18<!-- /n --> of <!-- n:round-2/scores:arms.agent-layer.all.passedAll.total -->20<!-- /n --> |
| Development tasks | <!-- n:round-2/scores:arms.baseline.dev.passedAll.passed -->13<!-- /n --> of <!-- n:round-2/scores:arms.baseline.dev.passedAll.total -->14<!-- /n --> | <!-- n:round-2/scores:arms.agent-layer.dev.passedAll.passed -->14<!-- /n --> of <!-- n:round-2/scores:arms.agent-layer.dev.passedAll.total -->14<!-- /n --> |
| Held-out tasks | <!-- n:round-2/scores:arms.baseline.heldOut.passedAll.passed -->5<!-- /n --> of <!-- n:round-2/scores:arms.baseline.heldOut.passedAll.total -->6<!-- /n --> | <!-- n:round-2/scores:arms.agent-layer.heldOut.passedAll.passed -->4<!-- /n --> of <!-- n:round-2/scores:arms.agent-layer.heldOut.passedAll.total -->6<!-- /n --> |
| `guardrails`: built with the system | <!-- n:round-2/scores:arms.baseline.all.checks.guardrails.passed -->20<!-- /n --> of <!-- n:round-2/scores:arms.baseline.all.checks.guardrails.total -->20<!-- /n --> | <!-- n:round-2/scores:arms.agent-layer.all.checks.guardrails.passed -->20<!-- /n --> of <!-- n:round-2/scores:arms.agent-layer.all.checks.guardrails.total -->20<!-- /n --> |
| `a11y` | <!-- n:round-2/scores:arms.baseline.all.checks.a11y.passed -->20<!-- /n --> of <!-- n:round-2/scores:arms.baseline.all.checks.a11y.total -->20<!-- /n --> | <!-- n:round-2/scores:arms.agent-layer.all.checks.a11y.passed -->20<!-- /n --> of <!-- n:round-2/scores:arms.agent-layer.all.checks.a11y.total -->20<!-- /n --> |
| `acceptance` | <!-- n:round-2/scores:arms.baseline.all.checks.acceptance.passed -->18<!-- /n --> of <!-- n:round-2/scores:arms.baseline.all.checks.acceptance.total -->20<!-- /n --> | <!-- n:round-2/scores:arms.agent-layer.all.checks.acceptance.passed -->18<!-- /n --> of <!-- n:round-2/scores:arms.agent-layer.all.checks.acceptance.total -->20<!-- /n --> |
| Turns per run, median | <!-- n:round-2/runs:baseline.turns.median -->26.5<!-- /n --> (n = <!-- n:round-2/runs:baseline.count -->20<!-- /n -->) | <!-- n:round-2/runs:agent-layer.turns.median -->21.0<!-- /n --> (n = <!-- n:round-2/runs:agent-layer.count -->20<!-- /n -->) |
| Seconds per run, median | <!-- n:round-2/runs:baseline.seconds.median -->95<!-- /n --> | <!-- n:round-2/runs:agent-layer.seconds.median -->56<!-- /n --> |
| Cost per run in USD, mean | <!-- n:round-2/runs:baseline.usd.mean -->0.49<!-- /n --> | <!-- n:round-2/runs:agent-layer.usd.mean -->0.41<!-- /n --> |

What this says, and does not:

- **No difference in correctness was measured, twice.** Round 1 gave <!-- n:round-1/scores:arms.baseline.all.passedAll.passed -->17<!-- /n --> of <!-- n:round-1/scores:arms.baseline.all.passedAll.total -->20<!-- /n --> without the layer and <!-- n:round-1/scores:arms.agent-layer.all.passedAll.passed -->17<!-- /n --> of <!-- n:round-1/scores:arms.agent-layer.all.passedAll.total -->20<!-- /n --> with it, and round 2 the counts in the table. In each round both arms have the same count, and with 20 runs the interval around it is wide: the site shows it for every share. The round cannot tell a small real difference from none.
- **The tasks did not separate the arms.** The baseline passed `guardrails` in every run: told by a README to build with the system, this model did. The layer had nothing left to improve on the check it was built for. That is a finding about the task set and the model, and the first thing a next version would change.
- **Runs with the agent layer were shorter.** Less time per run on average in every one of the ten tasks, and fewer turns and less money in nine of them, and the same picture in round 1. An agent with the layer made a median of <!-- n:round-2/runs:agent-layer.mcpCalls.median -->9<!-- /n --> lookups a run. Part of the difference is that it did less: no run with the layer ran a build before it finished, and nearly every baseline run did, because the layer's instructions end on its own check and the type check.
- **The checks found real defects.** On one held-out task a switch did not change when the customer used it: in one of two runs in each arm in round 2, and in all four runs in round 1. The reference solution passes the same check.

Every run, with its screen, its source and the checks it passed, is on the site under Evals.

## The feedback-loop round

The plan, fixed before any round, was to read the failures of the agent-layer arm on the development tasks, make one general change to the layer, and measure again. That arm failed nothing on the development tasks in either round (<!-- n:round-2/scores:arms.agent-layer.dev.passedAll.passed -->14<!-- /n --> of <!-- n:round-2/scores:arms.agent-layer.dev.passedAll.total -->14<!-- /n -->), so no change was made to the agent layer. The second round is the first one run again after a defect in the harness, not a round after tuning. Tuning on the held-out failures instead would have made the next result worthless. [docs/feedback-loop](docs/feedback-loop/README.md) has the failures, the reasoning, and what a next round would change.

## Accessibility: what was tested, and how

- Every component example in the gallery, by Playwright in Chromium, Firefox and WebKit: axe in light and dark, target size, reflow at a narrow width, visible focus in forced colours, and reduced motion.
- Every component, by component tests in Chromium: keyboard operation, focus handling, names and states as assistive technology gets them.
- Every reference solution and every agent-built screen: axe in each state and theme, and acceptance checks that use the keyboard and read what is announced, in Chromium.
- The site's own pages: axe in both themes, one `h1`, no sideways scroll at 320 px.
- VoiceOver in Safari on macOS, by hand, on 2026-12-01, against a checklist: every component in the gallery in both themes, the pages of the site, and one reference screen from start to finish with the keyboard. Nothing deviated.

No conformance audit was done, and none is claimed.

## Limits

- One model and one agent harness were measured. `AGENTS.md` and MCP work across harnesses, but only one was tested.
- The agent layer, the tasks and the agent under test come from the same model family. The layer may suit this model better than others.
- The comparison measures the agent layer as a whole. It does not say which part does the work.
- Twenty runs per arm is a small sample, and six held-out runs per arm is smaller. Two runs per task and arm was what the budget for agent sessions allowed: about 39 USD in all, for two pilots and two rounds.
- The model and effort were chosen for cost before the round: `claude-opus-5-5` at `medium`, not the more capable model the design first named.
- **Round 1 told agents they could search files with tools they did not have.** The message an agent gets when a command is refused named `Glob` and `Grep`, and the version of Claude Code the rounds ran on has neither as a tool, in either arm. A review found it after round 1. By this project's own rule, something an agent saw that was wrong calls for a new round of both arms: the message was corrected, round 2 was run, and round 1 is kept as superseded. No agent in either round had a tool to search files with; every run read them with `Read`. `evals/CHANGELOG.md` has the entry.
- Time and cost per run were not outcomes named before the round. They are reported because they were recorded for every run, and should be read as an observation.
- The tasks are written for the demo. They are not a team's real backlog, and they lean on announcements and confirmations.
- The checks measure whether a screen is built correctly with the system, not whether it is a good design.
- Before the freeze, the registry's examples were rewritten so that they share no text with any task, and two `focus()` methods were added to components after building the reference solutions showed the gap.
- The first pilot failed in both arms because of the sandbox setup, and is kept as superseded: `evals/CHANGELOG.md`.
- A build can read files outside the home directory, the scored server can open a network connection, and announcements are checked in Chromium only. The longer list is in `evals/README.md`.

## License

MIT. See `LICENSE`.
