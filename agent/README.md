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
| `task.json` | The prompt, and how the finished project is started for the check |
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

Each check starts the application the way the task says matters: `dev` runs the TypeScript with `tsx`, as `expressots dev` does, and `build` compiles with `tsc` and runs the output. The two differ, because only `tsc` records the types that decorators read, and two of the mistakes show in one and not the other.

### A task must fail untouched and pass when fixed

Before any model is involved, two stand-ins check the tasks. `none` changes nothing, so every task must fail under it. `reference` applies `solution/`, so every task must pass under it. Both cost nothing:

```sh
node agent/harness/run.ts --framework 4.3.1 --agent none --dry-run
node agent/harness/run.ts --framework 4.3.1 --agent reference --dry-run
```

The command exits with status 0 when that holds.

## Frameworks

[`frameworks/frameworks.json`](frameworks/frameworks.json) names the versions that can be measured. A published version is installed from npm. A version that is not published yet is packed from a built checkout of the monorepo, with `--repo`; its runs record the commit they were built from.

## Agents

| `--agent` | What runs |
| --- | --- |
| `none` | Nothing. For checking tasks |
| `reference` | The task's known fix. For checking tasks |
| `claude` | Claude Code, non-interactive (`claude -p`), with `--model` if given |

An agent is added in [`harness/agents.ts`](harness/agents.ts): a command to start it in the workspace, and a reading of its output for turns and tokens.

### What the agent can see

The agent runs inside [bubblewrap](https://github.com/containers/bubblewrap). The system is visible and read-only. Of the home folder it sees only its workspace, its own sign-in, and the Node installation. This repository is not visible to it, so the hidden checks and the reference fixes cannot be read, and neither can a checkout of the framework's source. It gets a private `/tmp` and its own process tree.

It is started with none of the settings, memory or tool servers of the person running the benchmark, so two people measuring the same agent measure the same thing.

`--no-sandbox` runs it unconfined. Use it to try the harness on a system without bubblewrap, not for results: unconfined, an agent can read the checks.

## What is recorded

One JSON file per run in `results/runs/`. `node agent/harness/report.ts` summarises them into `results/summary.md`.

- **Passed:** the project compiles and the hidden check passes in every mode the task names.
- **Turns:** model turns, as the agent counts them.
- **Tokens:** everything the model read and wrote, cached input included. Output tokens are listed separately.
- **Time and cost:** as the agent reports them.

What the agent printed is kept in `.cache/transcripts/` on the machine that ran it and is not committed: it can contain paths and account details.

## Limits

- **Five tasks, one family.** Scaffolding, validation and upgrade tasks are planned and not written.
- **Small samples.** Each summary says how many runs it rests on. Three runs show a direction, not a measurement to two digits.
- **One starting project.** It is small. A mistake is easier to find in it than in a real codebase.
- **The guidance file differs by version, on purpose.** What `expressots new` writes into `AGENTS.md` is part of a release. The benchmark measures the release as a person would get it, not the library alone.
- **Agents change.** A result belongs to the agent version and model named in it.
