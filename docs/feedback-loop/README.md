# The feedback loop

The plan for the eval, fixed before any agent ran, was this: after the first round, read the failures of the agent-layer arm on the seven development tasks, group them by cause, make one general change to the agent layer, and measure both arms again.

There was nothing to read. The agent-layer arm passed every check in all 14 of its runs on the development tasks, in round 2 and in round 1 before it. So no change was made to the agent layer. This page says what the rounds did find, and why the loop stopped there.

Round 2 is not a round after tuning. It is round 1 run again, because a message round 1 gave agents was wrong: the repository's README says what, under its limits. Round 2 is the round that counts, and round 1 is kept as superseded.

## What failed in round 2

Four of the 40 runs failed, all on the `acceptance` check. Every run in both arms passed `typecheck`, `build`, `guardrails` and `a11y`.

| Task | Split | Arm | Runs that failed | What was wrong with the screen |
|---|---|---|---|---|
| `familie` | development | baseline | 1 of 2 | A family member the customer added was not in the list afterwards |
| `tjenester` | held out | baseline | 1 of 2 | A switch did not change when the customer turned a service on or off |
| `tjenester` | held out | agent-layer | 1 of 2 | The same |
| `sim-bestilling` | held out | agent-layer | 1 of 2 | The message for a postcode that is not four digits could not be seen |

Round 1 failed in the same three places and nowhere else: the same check of `familie` in one baseline run, the same check of `sim-bestilling` in one agent-layer run, and the switch of `tjenester`, there in all four runs.

## Why no change was made

**The development tasks gave no failure to act on.** The only failing run on a development task was in the baseline arm, which the loop does not read: a change made to help the baseline would not be a change to the agent layer.

**The held-out tasks are not for tuning.** They exist so that a better later round cannot be explained by guidance fitted to the tasks. I read the `tjenester` failures of round 1 for one reason only: the same check failed in every run of both arms, which can mean the check is wrong. It is not. The screens do not work. In each, the page stops the click on the switch, saves, and sets the new value while the click is still being handled; the browser then puts the checkbox back to what it was before the click, so the switch shows the old state. The reference solution and the raw-HTML solution of the task both pass the same check, and so did two of the four runs in round 2.

That failure is a real finding about the design system. The baseline arm never saw `VdSwitch`'s guidance, the agent-layer arm did, and both built the same broken pattern, so the guidance did not prevent it. It does say how to ask a question first: handle `click`, call `preventDefault()`, and set the model after the customer confirms. The failing screens stopped every click that way, also the ones that need no question, and set the model in the same click once the save had answered. The guidance does not say that this leaves the switch showing its old state, and the component does not put it right. Whether the fix belongs in the guidance or in the component is the first question for a next version. It is not fixed here, because it was found on a held-out task after results were seen, and a change made from it could not then be measured on tasks it was not fitted to.

## What the rounds can and cannot say

- They cannot say the agent layer makes screens more often correct. Both arms passed 18 of 20 runs, and the intervals are the same. Round 1 gave the same count in both arms too.
- They can say the tasks were too easy to separate the arms with this model. A baseline that passes `guardrails` in 20 of 20 runs leaves the agent layer nothing to improve on that check.
- They show a difference in how the work was done. Runs with the agent layer took fewer turns, less time and less money, in both rounds. The numbers, with their counts, are in the repository's README and on the results page.
- Two rounds of the same comparison show how much a count moves by chance at this size: by one run in each arm.

## What a next round would change

1. Harder tasks, taken from where screens actually go wrong: a confirmation before a control changes, a form with dependent fields, a table that must work on a phone.
2. More than two runs per cell. Two were what the budget allowed.
3. A model that needs the guidance more, as its own comparison, decided before it is run.
4. A switch that stays right when its click is stopped, or guidance that says when not to stop it, measured on tasks written after the change.
