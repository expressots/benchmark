# v4 and three v5 prototypes, 5 December 2026

The four build tasks, with two agents, on ExpressoTS 4.5.0 and on the three v5 prototypes compared for decision D1 ([`prototypes/`](../prototypes)). Every one of the 96 runs passed. On every v5 prototype both agents did the same work with far less than on 4.5.0: Claude Code with 39–51% fewer tokens, Codex with 60–63% fewer. Between the three v5 styles the differences are small, and the two agents do not rank them the same way.

| | 4.5.0 | v5 decorators, legacy | v5 decorators, standard | v5 functional |
| --- | --- | --- | --- | --- |
| Claude: runs passed | 12 of 12 | 12 of 12 | 12 of 12 | 12 of 12 |
| Claude: turns, all runs | 92 | 61 | 52 | 64 |
| Claude: tokens, all runs | 2,889,216 | 1,684,865 | 1,428,508 | 1,763,944 |
| Claude: cost, all runs | $1.77 | $1.24 | $1.20 | $1.26 |
| Codex: runs passed | 12 of 12 | 12 of 12 | 12 of 12 | 12 of 12 |
| Codex: turns, all runs | 157 | 82 | 88 | 91 |
| Codex: tokens, all runs | 3,467,146 | 1,298,936 | 1,384,836 | 1,301,320 |

By task, medians of three runs, as turns (range) / tokens:

| Task | Agent | 4.5.0 | v5 decorators, legacy | v5 decorators, standard | v5 functional |
| --- | --- | --- | --- | --- | --- |
| `build-orders` | Claude | 10 (7–10) / 312,078 | 5 (5–7) / 138,570 | 4 (4–4) / 110,347 | 6 (5–7) / 159,008 |
| | Codex | 13 (9–14) / 264,782 | 6 (5–7) / 107,401 | 7 (7–9) / 126,162 | 7 (5–7) / 123,186 |
| `build-update-endpoint` | Claude | 9 (9–13) / 313,040 | 6 (6–6) / 170,443 | 4 (4–6) / 112,068 | 6 (5–8) / 164,332 |
| | Codex | 16 (16–20) / 430,901 | 9 (6–9) / 121,348 | 10 (7–11) / 125,596 | 9 (6–9) / 121,089 |
| `build-audit-log` | Claude | 5 (4–5) / 135,106 | 3 (3–4) / 75,190 | 3 (3–3) / 75,044 | 3 (3–3) / 73,443 |
| | Codex | 11 (9–12) / 167,044 | 6 (4–8) / 103,080 | 6 (5–7) / 103,415 | 6 (4–14) / 102,732 |
| `build-api-key-guard` | Claude | 7 (6–7) / 188,729 | 5 (5–6) / 135,755 | 5 (5–7) / 136,410 | 6 (5–7) / 156,595 |
| | Codex | 12 (11–14) / 269,832 | 7 (7–8) / 102,766 | 6 (5–8) / 103,100 | 8 (8–8) / 102,267 |

## Reading it

- **The v5 direction costs an agent much less than v4.** Every task, both agents, every v5 style. For Claude the largest gaps are on the two tasks with validation, `build-orders` and `build-update-endpoint`, where on v4 the agent has to find `@validatedBody` or write validation itself, while a v5 route takes its schema. Codex's gap is large on all four tasks, 38% on `build-audit-log` and 52–72% on the others (medians).
- **Part of that gap is the size of the prototypes, not only their design.** Each prototype is 160–300 lines with a short `AGENTS.md`, against the whole of v4. A complete v5 will be larger, so these numbers are an upper bound on what the redesign saves, not a forecast.
- **The style of the v5 API is not what moves the cost.** Claude used the fewest tokens with standard decorators (15–19% fewer than the other two); Codex used the most with them (6–7% more). With three runs per cell, neither is a ranking.
- **The tasks still do not fail,** so pass rate separates nothing here either.
- **Every agent run in both decorator styles gave its order route a `body` schema,** as the guidance says. So these tasks never exercised the legacy style's gap: a handler typed without a schema compiles there. Whether that matters is shown by the compiler, not by these runs ([what the compiler catches](../prototypes/README.md#what-the-compiler-catches)).
- **Turns are not comparable between the two agents.** Claude counts its model turns; Codex's are its commands and edits plus the final answer.

## What was run

- **Agents:** Claude Code 2.1.337 with `claude-sonnet-5-5`, and Codex CLI 0.174.0 with `gpt-6.1-terra` at Codex's default reasoning effort, both non-interactive and in the sandbox.
- **Frameworks:** ExpressoTS 4.5.0 from npm, and the prototypes `v5-decorators`, `v5-decorators-standard` and `v5-functional` at harness commit `d151170`, each with its own starting project and `AGENTS.md`.
- **Tasks:** the four `build-*` tasks, three runs each per framework and agent. `build-orders` is new in this round.
- **Checks on the harness, same day:** on 4.5.0 and each prototype, the reference solution passes every build task and an agent that does nothing fails every one. `build-orders`' v4 solution also passes on 4.3.1, 4.4.0 and 4.4.1.
- **Codex's plan limit:** after six runs Codex answered "You've hit your usage limit" for three runs, which did no work. Their records were removed and those runs were made again after the limit reset. The remaining Codex runs were made one per framework and task in rounds.

## What this does not show

- **Nothing about success rate**, for the reason above.
- **Time.** The machine was not otherwise idle; turns and tokens are not affected.
- **How a full v5 would compare.** These are prototypes of the API an agent meets, not the framework.

Each run is a file in [`runs`](runs).
