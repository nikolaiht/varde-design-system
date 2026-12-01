# RFC 0001: A design system that coding agents can use correctly

Status: written with the demo, and revised after its rounds. The numbers are in the README and on the site, each with its count; this document holds the reasoning.

## Problem

Product teams build screens with a design system, and more and more of that building is done by coding agents. An agent does not know a team's components. Given a package and a README written for people, it tends to reach for raw HTML, invent colours and spacing, or use a component in a way its author did not intend. The result builds and often looks plausible, which makes it expensive: someone has to notice.

A design system team can do two things about it. It can give agents what they need to use the system correctly, and it can measure whether that worked. This RFC describes one way to do both, small enough to read in an afternoon.

## Goals

1. An agent that builds a screen with the system uses its components and tokens, and the screen is accessible and does what it was asked to do.
2. The team can measure that, with deterministic checks, for a change to the system or to the guidance, before it reaches a product team.
3. What an agent is given is what a team would install: one package and one command, not a setup made for a benchmark.

Not goals: measuring whether a screen is a good design, replacing review by people, or comparing models or agent harnesses.

## What is known about the client's frontend

Retrieved 2026-11-29. Nothing else is assumed.

| Fact | Source |
|---|---|
| telenor.no is a Nuxt application (Vue): the pages have `id="__nuxt"`, load bundles from `/_nuxt/`, and carry `data-v-*` scoped-style attributes and `data-nuxt-data` | HTML of `https://www.telenor.no/` and `https://www.telenor.no/mobilabonnement/`, fetched directly |
| The same pages style with CSS custom properties that have semantic names and t-shirt sizes, for example `--color-text-strong`, `--color-surface-subtle`, `--color-border-default`, `--spacing-m`, `--radius-m` | Same HTML |
| The site bundle references Pinia | Same HTML and entry bundle |
| The public website for Telenor's Nova cloud platform is React with Vite | `https://github.com/TelenorNorway/nova-website` |
| Telenor's brand site offers a "Telenor UI Toolkit" in Figma | `https://brand.telenor.com/group/identity/telenor-ui-toolkit` |
| The npm package name `telenor-design-system` is a placeholder "claimed by the Telenor security team" with no content | npm registry search |

No public documentation site, repository or package for the design system itself was found. The demo therefore follows what telenor.no runs, Vue and Nuxt, and is otherwise its own: Varde is a made-up operator with its own name, colours, typeface and components.

## Design

Three layers, each usable without the next.

**Tokens and components** (`@varde/tokens`, `@varde/vue`). Semantic tokens as CSS custom properties in a light and a dark theme, and a small set of components on native HTML elements. This is a traditional design system, with types and a README for people.

**The agent layer** (`@varde/agent`), added by `varde init`:

- *Structured metadata* for every component, generated from the source and authored beside it: purpose, when to use it and when not to, props with their types, accessibility requirements, examples. One registry feeds the documentation site, the lookup tools and the checks, so they cannot disagree.
- *Instructions*: an `AGENTS.md` section and a skill that say how to build a screen with the system, in the order an agent works.
- *Lookup*: an MCP server and a command line with four tools: list components, get one component, search tokens by purpose or by value, and check code.
- *Guardrails*: lint rules that flag a raw element a component replaces, a hard-coded colour or size where a token exists, and an override of a component's styles. Every message says what was found, why it matters, what to use instead by name, and where to read more, because the reader is an agent that will act on it.

**Evals.** Ten screen-building tasks from a self-service application, each with a brief in Norwegian and acceptance checks written before any run. An agent builds each screen in two arms: a baseline that has the packages and the READMEs for people, and the same with the agent layer installed. Every run is scored by five deterministic checks: it type checks, it builds, it has no guardrail findings, axe finds no violation, and it meets the acceptance checks of the brief, which drive the screen with the keyboard. Seven tasks are for development, and three are held out and never looked at when the layer is tuned. After the first round, the failures of the agent-layer arm on the development tasks are read, one change is made to the layer, and both are measured again. That was the design; the next section says what happened.

## Decisions and their alternatives

| Decision | Alternative | Why this one |
|---|---|---|
| Metadata lives beside each component and is checked by the build | A separate documentation site as the source | Guidance that is not built with the code drifts from it. A mistyped key fails the build |
| Both a file of instructions and lookup tools | Instructions only, or tools only | Instructions say how to work; they cannot hold every prop of every component without crowding out the task. Tools answer the question an agent has at the moment it has it |
| Guardrails as lint rules with messages written for an agent | A review step by a second model | A rule is deterministic, free to run, and the same in an editor, in CI and in a score |
| Acceptance checks by role and name, accepting accessible equivalents | Checks for the Varde component | "Did it use the system" is one check, `guardrails`. The others must pass for a correct screen built by hand, or they measure the same thing five times. Every task has a raw-HTML solution that passes them and fails only `guardrails` |
| A baseline with types, a component README and a token table | A baseline with nothing | The comparison should isolate the agent layer. A baseline handicapped beyond that would flatter the result |
| The headline is the first round | The best round | It is the comparison made before anything was tuned on results |
| A held-out set | Tuning on all tasks | Without it, a better second round may only mean the guidance was fitted to the tasks |
| The registry's examples share no text with any task, enforced by a test | Examples from the same screens | An arm must not be handed near-solutions. The first version of the examples did overlap, and was rewritten before the freeze |
| Tasks, checks, arms and the split are frozen before any run, as a hash chain | Freeze by convention | A reader can verify that what scored a round is what was committed before it ran |
| Each run in an operating-system sandbox, with writes limited to source files | Trusting the permission rule alone | A build runs what an agent wrote. A review found a way to get a planted configuration loaded, and the first pilot found the sandbox broke every script: both are in the changelog |
| Runs stored in the repository and scored again in CI | Scores only | A score can be recomputed from the files the agent wrote, by anyone |

## What the rounds showed

The comparison was run twice: the first round gave agents a wrong message about their tools and was run again, and it is kept as superseded. Both rounds gave the same picture. It is not what the design set out to show, and that is the most useful thing in this document.

- **Both arms passed the same share of runs.** The baseline, told by a README for people to build with the system, did so in every run: it never failed the guardrails. The agent layer cannot improve a check that is already always passed. With a current model, "does the agent use the components at all" was the wrong question to build ten tasks around.
- **The failures were in behaviour, in both arms.** The clearest was a screen of switches where one asks a question before it changes: in six of the eight runs of that task over the two rounds, spread evenly over the arms, the page stopped every click and set the value afterwards, which leaves the switch showing its old state. The baseline never saw the component's guidance and the agent-layer arm did, and both failed alike: the guidance describes the pattern for the question and does not say where it breaks, so having it did not help. If guidance for agents is to earn its place, it would have to be there: in the patterns a README does not reach, not in the reminder to use the components. This round does not show that it does.
- **The layer changed how the work was done.** Runs with it were shorter and cheaper, in every task, in part because they did less: they looked things up where the baseline read files, and they did not run a build. For a team that pays for agent time, that is a result, but it was not a question asked before the round, so it is reported as an observation.
- **The loop stopped, by its own rule.** The agent-layer arm failed nothing on the development tasks in either round, so there was no failure to tune on, and the held-out failures are not for tuning. A harness that lets its author tune on whatever failed would have produced a nicer second round and a worthless one.

What follows for the design: the layers stand, and the eval needs harder tasks before it can say more. Tasks should come from the patterns where screens go wrong in practice, there should be more runs per task, and time and cost should be named as outcomes from the start.

## Limits

- One model and one agent harness were measured. `AGENTS.md` and MCP work across harnesses, but only one was tested.
- The agent layer, the tasks and the agent under test come from the same model family. The layer may suit this model better than others.
- The comparison measures the agent layer as a whole. It does not say which part does the work.
- The sample is small: two runs per task and arm, in each of two rounds of which one counts. Every share is shown with its count and an interval that says how small.
- The model and its effort were chosen for cost. A less capable model may need the layer more; that was not measured.
- The tasks are written for the demo. They are not a team's real backlog.
- The checks measure whether a screen is built correctly with the system, not whether it is a good design.
- Accessibility was tested as the README describes. No conformance audit was done.

## What a rollout in a real organisation would add

- **Tasks from real work.** Briefs taken from tickets and from screens that were built wrongly, with the product teams, so the set measures what hurts.
- **More than one harness and model**, since teams choose their own tools, and a run on every release of the system and of the agent layer.
- **Telemetry from use**, with consent: which guardrail findings fire in product repositories, which components are looked up, where agents give up. That is the feedback loop outside the lab.
- **Ownership.** Metadata reviewed with the component, by the people who review the component. A change to guidance treated as a change to an interface.
- **Migration.** Existing components gain metadata one at a time, most used first; the checks run as warnings in product repositories before they fail a build.
- **Design tooling.** The same registry as the source for the Figma library's documentation, so designers and agents read one description.

## Open questions

- Which tasks separate an agent that has guidance from one that does not? The first set did not.
- How much of any effect is the instructions, the lookup or the checks? Answering it needs arms that have one part each.
- Does guidance tuned on one model help or hurt another?
- What is the right size of a component's metadata before it costs more context than it saves?
- Where should a guardrail be an error and where a suggestion, for a team in the middle of a migration?
