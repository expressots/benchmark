# Agent benchmark

Does a release of ExpressoTS make a coding agent's work easier? This measures it: the same agent, the same tasks, two versions of the framework.

## How a run works

1. **A workspace is built.** The starting project in [`base/`](base) is copied, one task's mistake is put into it, and one version of the framework is installed. The project gets the `AGENTS.md` that `expressots new` ships with that version.
2. **The agent works.** It is given the task's prompt and nothing else. It may read and edit the project and run commands in it.
3. **The result is scored.** The project must compile, and the task's hidden check must pass against the running application.
4. **The run is recorded:** pass or fail, model turns, tokens, time and cost, in `results/runs/`.

## Tasks

A task is a folder in [`tasks/`](tasks):

| File | Purpose |
| --- | --- |
| `task.json` | The prompt, how the finished project is started for the check, and the environment it is started with (`env`, optional) |
| `start/` | Files that put the mistake into the starting project |
| `hidden/check.mjs` | The check. It is never copied into the workspace |
| `solution/` | The known fix, used only to prove that the task can be passed |

The first family is **recover**: the project has one mistake an agent commonly makes, and the prompt describes the symptom the way a person would report it.

| Task | The mistake | The symptom in the prompt |
| --- | --- | --- |
| `recover-unbound-dependency` | A class is injected and nothing provides it | The application does not start |
| `recover-missing-inject` | A constructor parameter has no `@inject` | `npm test` passes, `npm run dev` fails |
| `recover-body-not-parsed` | No body parser is registered | POST answers 500 |
| `recover-validation-skipped` | The body's rules are not applied in development | Invalid bodies are accepted |
| `recover-controller-not-served` | A controller is in no module | Its route answers 404 |

The second family is **build**: the project is the starting project as it is, and the prompt asks for something new, the way a person would ask for a feature. The check tests every rule the prompt states, so a partial answer fails.

| Task | What is asked | What it takes |
| --- | --- | --- |
| `build-update-endpoint` | `PATCH /api/users/:id` with a validated body | Validation that runs the same way under `tsx` and `tsc`, rules a single decorator does not express (at least one field, no other field), 400 and 404 answers. The framework answers a PATCH with 204 by default, which drops the returned user, so the 200 has to be declared |
| `build-audit-log` | An audit log of user creations, served at `GET /api/audit` | A new service wired into an existing one and into a new route, kept for the life of the process (in v4, a provider in the scope that keeps its entries), with the route served |
| `build-orders` | A new resource: orders with a nested validated body, a 422 for an unknown user, lookup by id and filtering by user, newest first | Several files, rules across nested arrays, a check against another service, statuses 201, 400, 404 and 422, and query parameters |
| `build-api-key-guard` | Creating users only with the key in `API_KEY` | Reading configuration, 401 and 403 answers with JSON bodies, and the other route left open. The key is set in `task.json`, so the agent knows its name and not its value |
| `build-admin-delete` | An admin-only `DELETE /api/users/:id` with Bearer tokens from `ADMIN_TOKEN` and `USER_TOKEN`, beside a new `GET /api/health` that answers everyone, the existing routes left open | Who is calling versus what they may do (401 against 403), a refused request that must change nothing, a 404 only the administrator learns, and a guard that must not spread to the public and existing routes. Added for the v5 guards of 4.6.0 |

Each check starts the application the way the task says matters: `dev` runs the TypeScript with `tsx`, as `expressots dev` does, and `build` compiles with `tsc` and runs the output. The two differ, because only `tsc` records the types that decorators read, and two of the mistakes show in one and not the other.

### A task must fail untouched and pass when fixed

Before any model is involved, two stand-ins check the tasks. `none` changes nothing, so every task must fail under it. `reference` applies `solution/`, so every task must pass under it. Both cost nothing:

```sh
node agent/harness/run.ts --framework 4.3.1 --agent none --dry-run
node agent/harness/run.ts --framework 4.3.1 --agent reference --dry-run
```

The command exits with status 0 when that holds.

## Frameworks

[`frameworks/frameworks.json`](frameworks/frameworks.json) names the versions that can be measured. A published version is installed from npm. A version that is not published yet is built and packed from a checkout of the monorepo, with `--repo`; its runs record the commit they were built from.

A published version is installed once and reused. A local one is reused only while the checkout stays at the commit it was installed from, and is built, packed and installed again when that changes (run `pnpm install` in the checkout first if its dependencies changed too). A checkout with uncommitted changes is refused, because no commit names what would be measured. `--dry-run` accepts one, and installs it every time.

A framework can also be a design **prototype** from [`prototypes/`](prototypes), built and packed from there: the three v5 prototypes compared for decision D1 are. Such an entry names its own starting project (`base`, a folder of `agent/`) and the folder of each task's known fix for it (`solution`, for example `solution.v5-functional`). A task with no such folder is skipped for that framework, so the recovery tasks, which plant v4 mistakes, run on v4 only.

`v5-preview-local` is the v5 preview as it ships in 4.6: `@expressots/core/next` with v4's names, packed from a checkout with `--repo`. Its starting project is [`base-v5-preview`](base-v5-preview): the same users API as every other base, with `npm run check` and `npm run inspect`. Its guidance, [`AGENTS.v5-preview.md`](frameworks/AGENTS.v5-preview.md), is the `AGENTS.md` that `expressots new --preview` writes, changed only where it describes the template's own files and deny-by-default guards. A local entry lists its `packages` when they are not v4's set.

```bash
node agent/harness/run.ts --framework v5-preview-local --repo ../expressots --agent reference --dry-run
```

## Agents

| `--agent` | What runs |
| --- | --- |
| `none` | Nothing. For checking tasks |
| `reference` | The task's known fix. For checking tasks |
| `claude` | Claude Code, non-interactive (`claude -p`), with `--model` if given |
| `codex` | Codex CLI, non-interactive (`codex exec`), with `--model` if given |

Codex is started without the configuration and rules of the person running it, so without `--model` it uses its own default model and reasoning effort, not theirs. It does not count model turns: its turns are its actions (each command it ran and each set of file edits) plus the final answer. Its tokens are counted as for Claude, and it reports no cost.

An agent is added in [`harness/agents.ts`](harness/agents.ts): a command to start it in the workspace, and a reading of its output for turns and tokens.

### What the agent can see

The agent runs inside [bubblewrap](https://github.com/containers/bubblewrap). The system is visible and read-only. Of the home folder it sees only its workspace, its own sign-in, and the Node installation. This repository is not visible to it, so the hidden checks and the reference fixes cannot be read, and neither can a checkout of the framework's source. It gets a private `/tmp` and its own process tree.

It is started with none of the settings, memory or tool servers of the person running the benchmark, so two people measuring the same agent measure the same thing.

`--no-sandbox` runs it unconfined. Use it to try the harness on a system without bubblewrap, not for results: unconfined, an agent can read the checks.

## What is recorded

One JSON file per run in `results/runs/`. `node agent/harness/report.ts` summarises them into `results/summary.md`.

- **Passed:** the project compiles and the hidden check passes in every mode the task names.
- **Turns:** as the agent counts them. Claude Code counts each tool call and the final answer, so two calls made in one answer are two turns.
- **Tokens:** everything the model read and wrote, cached input included. Output tokens are listed separately.
- **Time and cost:** as the agent reports them.

A run of Claude Code also has a `trace`, which says what the agent did on the way:

- `trace.calls`: each tool call in order, with the tool, a summary of its input (the file path, the pattern, or the command, at most 200 characters), the size of its result in characters, whether it failed, and the request to the model it came from.
- `trace.requests`: the tokens of each request to the model, in order.

The report turns it into a table of tool calls by task and framework. Runs recorded before the trace existed are left out of that table. Codex runs have no trace.

A trace holds no file contents and no tool output. In commands, the bodies of here-documents, the values of `NAME=value` assignments, and anything that looks like a token or a password are replaced by `…`. That is done by pattern, so look over new results before publishing them.

What the agent printed is kept in `.cache/transcripts/` on the machine that ran it and is not committed: it can contain paths, account details and everything the agent read.

## Limits

- **Nine tasks, two families.** Upgrade tasks, and the same tasks on other frameworks, are planned and not written.
- **Small samples.** Each summary says how many runs it rests on. Three runs show a direction, not a measurement to two digits.
- **One starting project.** It is small. A mistake is easier to find in it than in a real codebase.
- **The guidance file differs by version, on purpose.** What `expressots new` writes into `AGENTS.md` is part of a release. The benchmark measures the release as a person would get it, not the library alone.
- **Agents change.** A result belongs to the agent version and model named in it.
