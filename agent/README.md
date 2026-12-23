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

The command exits with status 0 when that holds. With `--agent reference`, `--npm-test` also runs the project's own `npm test` on each known fix: once without the task's `env`, as an agent would run it, and once with it.

## Frameworks

[`frameworks/frameworks.json`](frameworks/frameworks.json) names the versions that can be measured. A published version is installed from npm. A version that is not published yet is built and packed from a checkout of the monorepo, with `--repo`; its runs record the commit they were built from.

A published version is installed once and reused. A local one is reused only while the checkout stays at the commit it was installed from, and is built, packed and installed again when that changes (run `pnpm install` in the checkout first if its dependencies changed too). A checkout with uncommitted changes is refused, because no commit names what would be measured. `--dry-run` accepts one, and installs it every time.

A framework can also be a design **prototype** from [`prototypes/`](prototypes), built and packed from there: the three v5 prototypes compared for decision D1 are. Such an entry names its own starting project (`base`, a folder of `agent/`) and the folder of each task's known fix for it (`solution`, for example `solution.v5-functional`). A task with no such folder is skipped for that framework, so the recovery tasks, which plant v4 mistakes, run on v4 only.

`v5-preview-local` is the v5 preview as it ships in 4.6: `@expressots/core/next` with v4's names, packed from a checkout with `--repo`. Its starting project is [`base-v5-preview`](base-v5-preview): the same users API as every other base, with `npm run check` and `npm run inspect`. Its guidance, [`AGENTS.v5-preview.before-4.6.0.md`](frameworks/AGENTS.v5-preview.before-4.6.0.md), is the text the runs of 22 December 2026 had, from before the release. It is kept for them; do not use this entry for new measurements. It shares the starting project, so the [`.gitignore` added since](#runs-from-before-the-gitignore) holds for it too: a new run of this entry is not comparable with those of 22 December. A local entry lists its `packages` when they are not v4's set.

```bash
node agent/harness/run.ts --framework v5-preview-local --repo ../expressots --agent reference --dry-run
```

`v5-preview-4.6.0` is the released v5 preview from npm, on the same starting project. Its guidance, [`AGENTS.v5-preview.md`](frameworks/AGENTS.v5-preview.md), is the `AGENTS.md` that 4.6.0 ships in `templates/v5-preview`, changed only where it describes the template's own files and deny-by-default guards.

An entry with `variantOf` is a **variant** of another entry, its baseline, and gives only what differs from it. `scripts` changes npm scripts of the starting project. A variant that gives neither `source`, `version`, `base` nor `packages` runs on its baseline's install, so both have the same dependency tree.

| Entry | The one change | In the framework |
| --- | --- | --- |
| `v5-preview-4.6.0-t1` | The guidance shows one whole route in code, and the prose the code replaces is gone | [#1128](https://github.com/expressots/expressots/pull/1128) |
| `v5-preview-4.6.0-t2` | `npm test` runs `expressots check` first, and the guidance no longer says to run it after a change | [#1127](https://github.com/expressots/expressots/pull/1127) |

The next section measures them.

## Measuring a change to the v5 preview

A variant differs from `v5-preview-4.6.0` by one change. Both run in one **series**, and the report compares them within it.

### The commands

First, for free, see that the tasks hold for each entry. `none` must fail every task and `reference` must pass every one. This also installs the framework:

```sh
F=v5-preview-4.6.0,v5-preview-4.6.0-t1,v5-preview-4.6.0-t2
node agent/harness/run.ts --framework $F --task build --agent none --dry-run
node agent/harness/run.ts --framework $F --task build --agent reference --dry-run --npm-test
npm run agent:test
```

Then the paid runs, five rounds of the five build tasks. `--plan` lists what is still to do and runs nothing; without it the runs start:

```sh
export DISABLE_AUTOUPDATER=1
node agent/harness/run.ts --series v5-t1-t2 --rounds 5 --framework $F --task build --agent claude --model claude-sonnet-5-5 --plan
node agent/harness/run.ts --series v5-t1-t2 --rounds 5 --framework $F --task build --agent claude --model claude-sonnet-5-5
node agent/harness/report.ts
```

- **Order.** In a round, the frameworks run a task one after the other before the next task begins, so what is compared is minutes apart. Which framework goes first moves on by one with each task and each round. What drifts during the session therefore falls on all of them alike.
- **After a stop,** give the same command again. It counts the runs of the series in `results/runs/` and goes on with the rest. A run you interrupt is not recorded and is done again. If the agent itself ends with an error, such as a used-up limit, the command stops and does not record that run.
- **What must stay the same in a series:** the agent, its version, the model, the sandbox and the installed framework. The command refuses to go on when one of them changed. `DISABLE_AUTOUPDATER=1` keeps Claude Code from updating itself between two runs. Do not change a guidance file or a starting project during a series either: that is not detected.
- **Disk.** Every run leaves its workspace, about 160 MB, in `agent/.cache/runs/`: 12 GB for 75 runs. Nothing reads them afterwards.
- **The model is pinned** with its full name. An alias such as `sonnet` may name a newer model from one day to the next, and then two halves of a series would measure two models. `claude-sonnet-5-5` is the model of the recorded v5 and Express runs, so the cost below comes from it too.

### Runs from before the `.gitignore`

`base-v5-preview` had no `.gitignore` until 23 December 2026. It now has the one of the 4.6.0 template. Without it, all of `node_modules` (about 14,500 files) was committed in each v5 workspace, and a search that respects `.gitignore` went through it. The other starting projects have one.

- **Runs of any v5 preview entry from before it are not comparable with later ones.** Those are the 15 runs of `v5-preview-local` of 22 December 2026. They stay as recorded.
- **The ratio to Express (1.55 times the turns, 1.76 times the tokens) rests on those runs.** Run Express again, in one series with the v5 preview, before quoting a new one. The cheapest way is to add it to the first series, before its first run, where it shares the baseline's runs:

    ```sh
    F=v5-preview-4.6.0,v5-preview-4.6.0-t1,v5-preview-4.6.0-t2,express-5.2
    ```

    The 15 Express runs of 22 December cost $1.23, so five rounds add about $2.

### What it costs

The 15 recorded runs of the v5 preview (22 December 2026, `claude-sonnet-5-5`) cost $1.72, which is $0.57 for a round of the five tasks:

| Task | Mean cost of a run |
| --- | --- |
| `build-admin-delete` | $0.129 |
| `build-api-key-guard` | $0.138 |
| `build-audit-log` | $0.082 |
| `build-orders` | $0.126 |
| `build-update-endpoint` | $0.097 |

Five rounds are therefore $2.86 for each framework. The guidance of 4.6.0 is 4 KB longer than the one of those runs, which adds less than $0.01 to a run, so expect about **$3 for each framework: $9 for the baseline, T1 and T2** (75 runs, about an hour), and $18 for all four variants, in two series that each have a baseline. Single runs of one task differed by up to 25% in cost. Those runs are from before the `.gitignore`, so take this as an estimate; it was not measured on the present starting project.

### The rule

The report applies it to each variant that has a baseline in the same series: a variant is kept if a whole round (the turns of all five tasks) takes it fewer turns with ranges that do not overlap, or if its median is lower than the baseline's on four of the five tasks. With fewer than five runs of a task on either side it says "not enough runs". A run that ran out of time has no turns and does not count for this; add a round with `--rounds 6`.

### Adding a change that is on a branch (T3, T4)

A change to the framework's code is measured from a checkout of its branch.

1. **Put the branch on the release.** Everything the branch has besides its change is measured too. Make the checkout from the tag `v4.6.0` with only the change on it:

    ```sh
    cd ../expressots
    git worktree add ../expressots-t3 -b measure-t3 v4.6.0
    cd ../expressots-t3
    git cherry-pick <the commits of T3>
    pnpm install
    ```

2. **Add the entry.** `source` is `local`; `base`, `packages` and everything else come from the baseline:

    ```json
    "v5-preview-t3-local": {
        "variantOf": "v5-preview-4.6.0",
        "source": "local",
        "solution": "solution.v5-preview-t3",
        "guidance": "AGENTS.v5-preview.t3-authenticate.md"
    }
    ```

3. **Write its guidance:** a copy of `AGENTS.v5-preview.md` with the lines changed that the branch changes in the template's `AGENTS.md`. Without them the agent does not learn of the change, and the run measures nothing. For T3 that is the line "Who is calling" and the EXP1007 row; for T4 the line "A module" and the EXP4002 row.
4. **Write solutions that use the change,** in `tasks/<task>/<solution>/`, for the tasks where it applies. They prove that the installed build has the change. A task without that folder uses the baseline's known fix. T3 concerns `build-admin-delete`; T4 `build-admin-delete`, `build-audit-log` and `build-orders`, which add a controller. Leave the starting project as it is.
5. **Check it, then run it** in a series of its own, beside the baseline: runs of another day do not compare. `--repo` gives the checkout, for one label with `<label>=<path>`:

    ```sh
    F=v5-preview-4.6.0,v5-preview-t3-local,v5-preview-t4-local
    REPOS="--repo v5-preview-t3-local=../expressots-t3 --repo v5-preview-t4-local=../expressots-t4"
    node agent/harness/run.ts --framework $F $REPOS --task build --agent none --dry-run
    node agent/harness/run.ts --framework $F $REPOS --task build --agent reference --dry-run --npm-test
    node agent/harness/run.ts --series v5-t3-t4 --rounds 5 --framework $F $REPOS --task build --agent claude --model claude-sonnet-5-5
    ```

    In zsh, write `${=REPOS}` for `$REPOS`. Give each branch a checkout of its own: packing one label removes the tarballs of another from the same checkout.

To see what an agent gets with a variant and not with the baseline, compare two workspaces of a dry run in `agent/.cache/runs/`:

```sh
diff -r --exclude .git --exclude node_modules agent/.cache/runs/<baseline run> agent/.cache/runs/<variant run>
```

For a `local` variant, `package.json` and the lockfile differ too, because they name the packed tarballs. Compare the versions of other packages in the two lockfiles: a dependency released in between is a second difference. If there is one, delete the baseline's install as below and install both again.

**When the cache holds an older install.** Installs are in `agent/.cache/frameworks/<label>`. A `local` one is made again by itself when its checkout is at another commit. One from npm is made once and never again, so after a change to its `version`, or to the `package.json` of its starting project, delete that folder and run any dry run. `installed.json` in it says what is installed. Do neither during a series. T1 and T2 have no folder of their own: they use `v5-preview-4.6.0`.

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

One JSON file per run in `results/runs/`. `node agent/harness/report.ts` summarises them into `results/summary.md`, and compares each variant with its baseline.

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
