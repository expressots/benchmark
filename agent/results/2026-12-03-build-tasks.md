# Build tasks and a second agent, 3 December 2026

The first run of the build tasks, where the agent adds a feature rather than fixes a planted mistake, with two agents on ExpressoTS 4.3.1 and 4.4.1 from npm. Every run but one passed, and that one failed in the harness, not in the agent's code. Claude Code did the same work on 4.4.1 with 15% fewer turns and 22% fewer tokens than on 4.3.1. Codex did not: it took more of both on 4.4.1.

| | Claude, 4.3.1 | Claude, 4.4.1 | Codex, 4.3.1 | Codex, 4.4.1 |
| --- | --- | --- | --- | --- |
| Runs passed | 9 of 9 | 9 of 9 | 9 of 9 | 8 of 9 (see below) |
| Turns, all runs | 87 | 74 | 100 | 118 |
| Tokens, all runs | 3,030,128 | 2,350,971 | 2,229,227 | 2,709,556 |
| Cost, all runs | $2.04 | $1.60 | not reported | not reported |

By task, medians of three runs, with the range of turns:

| Task | Agent | Turns, 4.3.1 | Turns, 4.4.1 | Tokens, 4.3.1 | Tokens, 4.4.1 |
| --- | --- | --- | --- | --- | --- |
| `build-update-endpoint` | Claude | 13 (12–18) | 10 (10–13) | 599,937 | 379,387 |
| | Codex | 14 (11–14) | 17 (16–18) | 367,272 | 433,440 |
| `build-audit-log` | Claude | 5 (5–6) | 5 (5–6) | 130,846 | 137,176 |
| | Codex | 7 (7–9) | 8 (6–11) | 131,351 | 212,449 |
| `build-api-key-guard` | Claude | 10 (7–11) | 7 (6–12) | 262,211 | 214,993 |
| | Codex | 13 (9–16) | 13 (12–17) | 251,634 | 251,050 |

## Reading it

- **The tasks still do not fail.** They were written so that an agent could fail them, and none of these did. Like the recovery tasks, they separate the versions by effort only. The 4.6.0 gate is judged on pass rate first, so harder tasks are still needed.
- **For Claude, the update endpoint carries most of the difference.** On 4.4.1 all three runs validated the body with the framework's `@validatedBody`; on 4.3.1 none did, and each wrote its validation another way. The transcripts keep only the final answer, so they do not show where the extra turns went.
- **Codex took more on 4.4.1, most of it on the update endpoint.** With three runs per cell this is a direction and not a measurement, but it is the first result where 4.4 did not help an agent.
- **Turns are not comparable between the two agents.** Claude counts its model turns; Codex reports none, so its turns are its commands and edits plus the final answer.

## The run that failed

Codex on 4.4.1, `build-api-key-guard`, run 2, is recorded as failed: in `dev` mode its application "did not start serving requests" within the harness's 45 seconds. Its code is correct. The same workspace, scored again three times afterwards, passed in both modes every time. The machine was busy with builds and tests of the framework during the runs, which is the likely cause. The run file is left as it was recorded.

## What was run

- **Agents:** Claude Code 2.1.336 with `claude-sonnet-5-5`, and Codex CLI 0.174.0 with `gpt-6.1-terra` at Codex's default reasoning effort, both non-interactive and in the sandbox. Codex ran without the configuration and rules of the person running it.
- **Frameworks:** ExpressoTS 4.3.1 and 4.4.1 from npm.
- **Tasks:** the three `build-*` tasks, three runs each, harness at `a4d6b3f`.
- **Checks on the harness, same day:** on 4.3.1, 4.4.0 and 4.4.1 the reference solution passes every build task and an agent that does nothing fails every one.

## What this does not show

- **Nothing about success rate**, for the reason above.
- **Time.** Other work ran on the machine during the runs, so the recorded times are not comparable. Turns and tokens are not affected.
- **Nothing about other frameworks.** The cross-framework baselines are still to be written.

The per-task summary is in [`summary.md`](summary.md) and each run is a file in [`runs`](runs).
