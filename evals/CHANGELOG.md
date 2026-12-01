# Changelog of the eval harness

Every change made to the eval after a round has run goes here: what was wrong, how it was found, and what it did to the numbers. The two rules that decide what a change leads to are in `README.md`, under "Changes after a round has run".

An entry says:

- the date, and the round or rounds it concerns;
- what was wrong, and how it was found;
- which rule applied: a new round of both arms (something an agent saw), or every stored round scored again (something only the scorer uses);
- what it did to the numbers, with the counts before and after;
- the name of the entry the change was frozen as in `evals/freeze.json`, and the commit.

## 2026-12-01: the round `pilot-1` is superseded

- **Round.** `pilot-1` (run as `pilot`): `smoke` once in each arm, with `claude-fable-5-2`, under the entry `freeze-1`.
- **What was wrong, and how it was found.** Every command an arm allows failed in the sandbox, in both arms: `pnpm typecheck`, `pnpm lint` and `pnpm build` printed the header of the script and then `Error: spawn EPERM`, and `npm run …` and `npx varde …` ended with 255 and nothing said. It was read in the event logs of the two runs. The cause was found by running the same commands, with the same settings and the environment of a run, through `@anthropic-ai/sandbox-runtime`: a run was given the `PATH` of whoever started the round, and that held a directory reached through a symbolic link inside the home directory, which the sandbox keeps from a command. Node gives up its search of the `PATH` at such a directory with `EPERM`, where a shell passes it by, so `node` started and nothing Node tried to start did. With that one directory taken off the `PATH` every command ran. Nothing else in the settings of the sandbox was in the way.
- **What was changed.** The `PATH` of a run is put together by the harness (`src/runner/env.ts`): the `bin` of the Node installation, where `pnpm` is, and the directories of the system. `test/sandbox.test.ts` runs every command each arm allows under the runtime, shows the failure with a linked directory on the `PATH`, and holds the denials.
- **Which rule applied.** Something an agent saw was wrong (what its commands did): a new round of both arms. `pilot-1` is kept, marked as superseded in its manifest.
- **What it did to the numbers.** A pilot is in no result. Both runs of `pilot-1` are runs in which no script could be run.
- **Frozen as.** `freeze-2`, with the change of model below. `pilot-2` is the pilot run under it: every command ran in the sandbox in both arms.

## 2026-12-01: the model of the eval, before any round

- **Round.** None: made after `pilot-1` and before `pilot-2` and `round-1`.
- **What was changed.** The model every run is made with is `claude-opus-5-5` with the effort `medium`, in both arms, where the design named `claude-fable-5-2`. The project owner chose it for cost, with a ceiling of 30 USD for every session of the eval.
- **Which rule applied.** Something an agent saw: a new entry of the freeze, and `pilot-1`, which was run with the other model, was superseded already.
- **Frozen as.** `freeze-2`.

## 2026-12-01: nothing was changed after `round-1`

- **Round.** `round-1`: ten tasks, two arms, two runs of each, under `freeze-2`. It stopped once at its budget and was continued with a higher one; the manifest says when.
- **What was read.** Every failing run. The four runs of `tjenester` failed the same acceptance check in both arms, which was read as a possible defect of the check. It is none: the switch of those screens does not change, and the reference solution and the raw-HTML solution pass the check.
- **What was changed.** Nothing an agent sees and nothing that scores. The agent-layer arm failed nothing on the development tasks, so the feedback loop had no change to make: `docs/feedback-loop/README.md`.
- **A later entry of the freeze** (`freeze-3`) holds the lockfile of the repository after the documentation site was added to the workspace, and the command that renders a stored run for the site. Neither changes what an agent saw or how a run is scored, and `score --round --check` holds the stored scores of every round against it.

## 2026-12-01: `round-1` told agents of two tools they did not have, and is superseded

- **Round.** `round-1`, and `pilot-2`, which is a trial of the harness and in no result.
- **What was wrong, and how it was found.** The message a refused command gets says an agent may search files "with `Read`, `Glob` and `Grep`". The version of Claude Code the round ran on (2.1.332) has no `Glob` and no `Grep` tool: the preflight in the manifest lists the tools of each arm, and neither is among them. An independent review of the repository found it after the round, by reading the manifest against the message. In the 40 runs, `Grep` was called twice, both times in the baseline arm, and failed; every run read files with `Read`. The first command of most runs, a `cat` or `ls`, was refused, which is as intended.
- **Which rule applied.** Something an agent saw was wrong, in both arms alike: a new round of both arms.
- **What was done.** The message names only `Read`, which every session has (`src/runner/permissions.ts`). Both arms were run again as `round-2`, with the same tasks, limits and number of runs, and `round-1` is marked as superseded in its manifest and kept. The project owner raised the ceiling for the sessions of the eval to hold it: the two pilots and the two rounds cost about 39 USD in all.
- **What it did to the numbers.** Passed every check: 17 of 20 in each arm in `round-1`, 18 of 20 in each arm in `round-2`. The agent-layer arm passed 14 of 14 on the development tasks in both. The failing checks are the same three in both rounds; the switch of `tjenester` failed in 4 of 4 runs in `round-1` and 2 of 4 in `round-2`. No agent called `Glob` or `Grep` in `round-2`.
- **Frozen as.** `freeze-4`.

## 2026-12-01: the build check read an error in one form only

- **Round.** None is changed: no stored run fails its build.
- **What was wrong, and how it was found.** A run that does not build gets, as its findings, the lines Nuxt reports an error on. Nuxt writes ` ERROR  …` to a terminal and `[error] …` where the variable `CI` is set, and the check read the first form only. Where `CI` is set, a run that does not build got one finding that said the exit code and nothing more. The first run of the tests of the harness on a Linux runner found it, on the fixture that fails its build.
- **Which rule applied.** Something only the scorer uses: every stored round that counts is scored again.
- **What it did to the numbers.** Nothing. `pilot-2` and `round-2` were scored again under the new entry and give the scores they had.
- **Frozen as.** `freeze-5`.
