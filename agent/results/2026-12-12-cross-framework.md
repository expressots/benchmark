# ExpressoTS against Express, Hono and NestJS, 12 December 2026

The first cross-framework run: the four build tasks on ExpressoTS 4.5.1, Express 5.2, Hono 5.0 and NestJS 12.6, with the v5 standard-decorators prototype in the same session. Every one of the 60 runs passed.

ExpressoTS 4.5.1 cost the agent about three times what the other three did. The three competitors are within 8% of each other. The v5 prototype took 55% fewer tokens than 4.5.1, but 26–36% more than Express, NestJS and Hono.

| Claude Code, 12 runs each | Passed | Turns, all runs | Tokens, all runs | Against Express | Cost, all runs |
| --- | --- | --- | --- | --- | --- |
| Express 5.2 | 12 of 12 | 51 | 1,317,653 | | $1.24 |
| NestJS 12.6 | 12 of 12 | 50 | 1,379,360 | +5% | $1.42 |
| Hono 5.0 | 12 of 12 | 54 | 1,423,672 | +8% | $1.32 |
| v5 prototype, standard decorators | 12 of 12 | 61 | 1,788,162 | +36% | $1.59 |
| ExpressoTS 4.5.1 | 12 of 12 | 113 | 3,946,413 | +199% | $2.70 |

By task, medians of three runs, as turns (range) / tokens:

| Task | Express 5.2 | Hono 5.0 | NestJS 12.6 | v5 prototype | ExpressoTS 4.5.1 |
| --- | --- | --- | --- | --- | --- |
| `build-api-key-guard` | 4 (4–4) / 103k | 4 (4–6) / 103k | 4 (3–4) / 101k | 5 (5–7) / 147k | 9 (8–10) / 311k |
| `build-audit-log` | 4 (4–5) / 100k | 4 (4–5) / 102k | 3 (3–4) / 77k | 3 (3–3) / 76k | 5 (4–5) / 136k |
| `build-orders` | 4 (3–5) / 103k | 4 (3–5) / 105k | 6 (5–6) / 177k | 6 (4–6) / 180k | 11 (10–12) / 392k |
| `build-update-endpoint` | 5 (4–5) / 130k | 5 (4–6) / 131k | 4 (3–5) / 113k | 6 (6–7) / 184k | 13 (13–13) / 496k |

## Reading it

- **ExpressoTS 4.5.1 is the most expensive of the four for an agent.** The ranges of turns do not overlap with any other framework's, on any task. The gap is widest on the two tasks with validation and on the guard. On 4.5.1 the agent has to find `@validatedBody` or the guard API. The other three use patterns agents know.
- **The three competitors are close to each other.** Express used the fewest tokens over all, NestJS the fewest on two of the four tasks, and Hono was within 8% of Express.
- **The v5 prototype halves 4.5.1's cost but does not reach the others.** It is level with the best on `build-audit-log`, the task with the least new API to learn. It is 46–75% above the best on the other three.
- **A likely reason, not shown by these runs:** Express, NestJS and Hono are in the model's training data, so the agent writes them from memory. The prototype exists nowhere but in its starting project, so the agent learns it from `AGENTS.md` and its type definitions in every run. The transcripts keep only the final answer, so they do not show where the turns went.
- **The tasks still do not fail.** All 60 runs passed, so pass rate separates nothing. These results compare effort only.

## What was run

- **Agent:** Claude Code 2.1.346 with `claude-sonnet-5-5`, non-interactive, in the sandbox.
- **Frameworks:**
  - ExpressoTS 4.5.1 from npm.
  - The baselines from npm at the versions their starting projects pin: `express` 5.2.1; `hono` 5.0.2 with `@hono/node-server` 2.1.11 and `@hono/zod-validator` 0.9.1; `@nestjs/core`, `@nestjs/common` and `@nestjs/platform-express` 12.6.3, with class-validator 0.15.1.
  - The `v5-decorators-standard` prototype, installed on 5 December. The installed build differs from the committed source in the wording of one error message, about a constructor with parameters, which none of the tasks reaches.
- **Tasks:** the four `build-*` tasks, three runs each, harness at `6d9c5cb`. The baselines ran in three interleaved rounds, each running every framework and task once (20:46–21:27). The prototype ran in three rounds right after (21:42–21:50).
- **Starting projects:** each baseline has the same users API as the ExpressoTS one (`GET` and `POST /api/users`, no validation), built the way that framework's own starter builds it.
  - NestJS starts in dev mode with `nest start`, as `npm run dev` does there. `tsx` emits no decorator metadata, and NestJS's dependency injection needs it.
  - Hono's project resolves modules as `nodenext`, as Hono's Node template does, so its subpath exports resolve.
- **Guidance:** each project ships an `AGENTS.md` (in [`frameworks/`](../frameworks)).
  - The ExpressoTS ones are the framework's own. **The Express, Hono and NestJS ones were written for this benchmark**, to the same template and depth: entry points, commands, writing a route with validation, errors, three mistakes to avoid.
  - They are not those frameworks' official guidance. The Hono one was checked against Hono 5.0.2's behaviour.
- **Checks on the harness, same day:** on every framework above, the reference solution passes every build task and an agent that does nothing fails every one.

## What this does not show

- **Success rate,** for the reason above.
- **Other agents or models.** Only Claude Code with Sonnet ran. Codex and a smaller model are still to come.
- **The official guidance of the other frameworks.** Their own `AGENTS.md` files, where they exist, may cost an agent less or more than ours.
- **A full v5.** The prototype is 300 lines with a short `AGENTS.md`; the framework will be larger.
- **Time.** The machine was used lightly during the runs; turns and tokens are not affected.

Each run is a file in [`runs`](runs).
