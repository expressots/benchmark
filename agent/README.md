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

**The prompts of `build-update-endpoint`, `build-orders` and `build-audit-log` changed on 2026-12-27.** They now say that the new routes are open to every caller, which the hidden checks always expected: a framework that closes routes by default was measured against a rule nobody had told it. Runs of these tasks from before that day are not comparable with runs after it. Each run now records which text the prompts had (`prompts`, one value for all tasks together; earlier runs have none). The report gives each text a section of its own, so no figure mixes two, and a series refuses to go on when a prompt has changed.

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

`v5-main` is the v5 preview as it stands on the framework's `main` at commit `eb2a4c351`, 32 commits after 4.6.0, packed from a checkout. Starting project, guidance and known fixes are those of `v5-preview-4.6.0`: `templates/v5-preview` is the same at both commits.

`expressots-5.0` is ExpressoTS 5.0 as it is on the framework's `main`, where `@expressots/core` itself is v5, packed from a checkout. Its starting project is made from the framework's starter at the install, the checkout's `templates/starter`, or `templates/v5-preview` as the folder was called before (`template.dir` has both names, and the first one the checkout has is used; the commit a run records says which): `template.files` in `frameworks.json` are taken from it word for word, with `AGENTS.md`, the `docs/agents.md` it points to, `src/auth/`, `src/env.ts` and the npm scripts among them, and [`base-v5`](base-v5) replaces the application with the users API of every other base. It is written as the template is since [#1264](https://github.com/expressots/expressots/pull/1264): the controller calls the repository, and there is no use case, because the template keeps one only for a route that does more than one thing. As in the template since [#1285](https://github.com/expressots/expressots/pull/1285), a route's options are in a const and `Input<typeof Create>` types its handler. The template also validates the body of `POST /users`, and since #1285 gives its texts a maximum length. The base does neither, because no other base does: it would answer 400 where they answer 201. For the same reason the known fixes set no maximum that a task's prompt does not name. The starter's test of the built application, `test/built/`, comes with the base, because every user of `expressots new` has it: `npm test` also builds the application, starts it and sends it two requests. As its comment tells a user whose demo is gone, two lines of it name routes of this application: a public `GET`, and one that answers 401 without a token. Both routes for users are open here, as in every other base, so the base has one route more for the second line, `GET /api/me` in `src/me.controller.ts`, which returns the caller's name. `template.omit` names what is left out: the README, and the template's own examples (health, audit log, metrics, the use case that also publishes an event), several of which would answer a task. Finding and deleting a user, which the template has in its controller and repository, are not in the base's either. The guidance is therefore always that of the measured commit. When the template gets a new file, or loses one that is taken, the install stops and names it. As `expressots new` does, the harness writes a `.env` from `.env.example` with a random value for each token; the application does not start when the two are the same. Its series is [below](#the-comparison-that-decides-about-50).

An entry with `variantOf` is a **variant** of another entry, its baseline, and gives only what differs from it. `scripts` changes npm scripts of the starting project. A variant that gives neither `source`, `version`, `base` nor `packages` runs on its baseline's install, and so on its baseline's checkout. A variant with an install of its own starts from its baseline's lockfile, so both get the same versions of all other packages. The harness compares the two lockfiles after the install, and says so or lists what differs. Such a variant needs its baseline in the same command, or installed before.

| Entry | The one change | In the framework |
| --- | --- | --- |
| `v5-main-t1` | The guidance shows one whole route in code, and the prose the code replaces is gone | [#1128](https://github.com/expressots/expressots/pull/1128) |
| `v5-main-t2` | `npm test` runs `expressots check` first, and the guidance no longer says to run it after a change | [#1127](https://github.com/expressots/expressots/pull/1127) |
| `v5-main-t3` | `createApp(..., { authenticate })` also takes a plain function, and the guidance says so | [#1165](https://github.com/expressots/expressots/pull/1165) at `4f31fca91` |
| `v5-main-t4` | `createApp([UserModule, HealthController])` also takes controllers without a module, and the guidance says so | [#1164](https://github.com/expressots/expressots/pull/1164) at `76812029e` |

**Which to use:** `v5-main` and its four variants to decide on T1 to T4, in the one series of the next section. `v5-preview-4.6.0` to measure the release as people get it from npm, for example beside Express. Its variants `v5-preview-4.6.0-t1` and `-t2` are the same two ideas on the release and need no checkout. They stay for that and are not needed for the series; the example in `v5-preview-4.6.0-t1` is an earlier one, not the text of #1128. Do not compare a `v5-main` entry with a 4.6.0 one: 32 commits lie between them.

## The comparison that decides about 5.0

The goal for 5.0: over the five build tasks, at most 25% more tokens than on Express, and fewer than on NestJS and Hono if possible. The series `v5-gate` measures `expressots-5.0` beside `express-5.2`, `hono-5.0` and `nestjs-12.6`: 5 rounds × 5 tasks × 4 frameworks = **100 runs**, about **$11 to $13** and **65 to 80 minutes**.

You need Node 22.18 or later, pnpm, Claude Code, signed in, and [bubblewrap or Landlock](#what-the-agent-can-see). The commands are for bash and zsh, in the folder of this repository.

**1. Check out the commit to measure,** in a folder of its own beside this repository, so that work on the framework does not move it:

```sh
git clone --branch main https://github.com/expressots/expressots ../expressots-5.0
(cd ../expressots-5.0 && pnpm install --frozen-lockfile)
```

**2. Check everything, for free.** No model runs, and it takes about 11 minutes, more when it still has to install the frameworks. The first 20 lines must say `FAIL` (`none` changes nothing), the next 20 `PASS` (`reference`, with `npm test`), and the harness's tests must pass. The command stops at the first of the three that does not hold:

```sh
npm run agent:gate:check
```

**3. See the plan,** also free. It says what confines the agent, and it must say `0 of 100 runs are recorded, 100 to do.`:

```sh
npm run agent:gate -- --plan
```

**4. The paid run.** After a stop, the same command goes on where it was:

```sh
npm run agent:gate
```

To see one round before paying for five, begin with `npm run agent:gate -- --rounds 1`. It makes 20 runs, for about $2.50, and `npm run agent:gate` later goes on in the same series with the other 80. Between the two, Claude Code must stay at its version, and so must the checkout and the prompts: the command refuses to go on otherwise. Claude Code can update itself when you use it for something else, so set `DISABLE_AUTOUPDATER=1` there too.

**5. The report,** written to `agent/results/summary.md`:

```sh
npm run agent:report
```

Under "Frameworks against Express" it states for each framework the number of runs, how many passed, the median turns and tokens, and the percentage against Express, then the same by task. It gives two figures and says whether each meets the goal: the median run, and a **whole round**, the tokens of all five tasks added up. The median run depends on which task happens to lie in the middle; the round counts every task, so prefer it when the two disagree. A run that is out of time has no tokens and is in neither, which flatters that framework: the report says so.

[While it runs](#while-it-runs) holds here too. Do not pull in `../expressots-5.0` before the series is complete: the command refuses to mix two commits. To measure a later `main`, pull, install, and give the series another name: `npm run agent:gate -- --series v5-gate-2`. The runs leave about 20 GB in `agent/.cache/runs/`, and the check 8 GB, which can be deleted once it has passed.

### Runs from before the present starter

The starting project of `expressots-5.0` changed twice on 27 December 2026 and once on 28 December. **Runs of `expressots-5.0` from before the last change are not comparable with later ones:**

- With the framework's commit `6fcdc8cca`, `src/users` has 4 files instead of 7, `AGENTS.md` is half as long, and `docs/agents.md` is new.
- With `52e44b12f`, everything is imported from `@expressots/core` instead of `@expressots/core/next`, `AGENTS.md` begins with one command that shows every file a small change needs and ends with a trial by hand in one line, and handlers take their types from `Input<typeof Route>`.
- With `6e58efe16`, `npm test` also builds the application, starts it and calls it, which makes it about 3 seconds longer (6 to 9 on one machine). `AGENTS.md` says that a trial by hand proves nothing more, where it had a long command for one before. It shows a guard of one's own, and its first command fits this base. The base has the route `GET /api/me`.

**No older run of any framework is comparable either** with one under Landlock from now on: the prompts there have [one sentence more](#what-the-agent-can-see) since #18. The goal that is published is therefore measured in a new series, with all four frameworks in it. Where `v5-gate` was already begun, add `--series v5-gate-2` in steps 3 and 4:

```sh
npm run agent:gate -- --series v5-gate-2 --plan
npm run agent:gate -- --series v5-gate-2
```

### Where the price comes from

Recorded runs of the build tasks with `claude-sonnet-5-5`, means for one run:

| Framework | Runs | Cost | Time | Median tokens | From |
| --- | --- | --- | --- | --- | --- |
| `v5-main` | 25, five tasks | $0.122 | 37 s | 159,951 | 26 December 2026 |
| `express-5.2` | 15, five tasks | $0.082 | 22 s | 98,084 | 22 December 2026 |
| `express-5.2` | 12, four tasks | $0.103 | 32 s | 103,383 | 13 December 2026 |
| `hono-5.0` | 12, four tasks | $0.110 | 36 s | 107,216 | 13 December 2026 |
| `nestjs-12.6` | 12, four tasks | $0.119 | 38 s | 104,090 | 13 December 2026 |

25 runs of each come to $11. The four tasks of 13 December are without `build-admin-delete`, one of the dearer ones, and Claude Code is a newer version now, so allow $13. The agent's own time comes to about an hour; scoring added about 5 seconds a run in the series of 26 December.

These rows are from different days and versions of Claude Code, so they are a price and not a comparison. They do suggest that the goal is far: the old preview took about 60% more tokens than Express.

### What may be unfair

The prompts and the hidden checks are the same files for all four, and the checks only send HTTP requests. What is not equal:

Against v5:

- **Routes are closed by default.** A v5 agent has to mark a new open route as public, and on the others there is nothing to do. The prompts now ask for open routes, so this is work the framework asks for and no longer a trap.
- **The guidance is more than one and a half times as long,** and is read with every request: 5,991 characters for v5 at `6e58efe16`, 3,345 for Express, 3,204 for Hono, 3,704 for NestJS. It points to `docs/agents.md`, another 11,291 characters, which costs only the agent that opens it. It is what a user gets, so it is part of what is measured.
- **`npm test` does more.** It also runs `expressots check`, and it builds the application, starts it and sends it two requests. That makes it about 3 seconds longer, 9 to 13 in all under Landlock, where the tests of the others only call the application in the test's own process. In return, its guidance tells the agent that it needs no trial by hand.
- **One route more to read.** `GET /api/me` is there for that test, and no other base has it.
- **More files.** The template's layout has a controller, a repository, a DTO and a module for users, where Express and Hono have two files and NestJS has two and the application's module.
- **The model knows the others** from years of public code.

For v5:

- **It starts with authentication.** The template has a Bearer token authenticator with two roles, and a validated environment, and `GET /api/me` shows a route that needs a caller. The others write that themselves in `build-admin-delete`, and part of it in `build-api-key-guard`.
- **Its guidance is a product's; theirs was written for this benchmark,** in the same style and shorter.

Against NestJS: its base has a unit test that lists the providers by hand, so in `build-audit-log` giving `UserService` a dependency breaks `npm test` until the test is changed too. The tests of the other three go through the application. Its `npm test` and `dev` also compile first.

**The secrets in `task.json` are longer than in earlier runs.** `API_KEY`, `ADMIN_TOKEN` and `USER_TOKEN` had 13 to 16 characters. The v5 template and its guidance ask for at least 32, so an agent that did as told got an application that refused to start under the check. They now have 32 or more, for every framework. The agent never sees them, and no check compares their length, so earlier runs stand.

## Measuring a change to the v5 preview

Four changes, T1 to T4, are measured in one **series** against one baseline, `v5-main`. The report compares each with the baseline within that series.

### The commands

They work in bash and in zsh, pasted one block after the other. Begin in the folder that holds `benchmark` (this repository) and `expressots` (a clone of the framework) side by side. You need Node 22.18 or later, pnpm, and for the paid runs Claude Code, signed in, and [bubblewrap or Landlock](#what-the-agent-can-see).

**1. Check out the three commits**, each in a git worktree beside the clone. The branch you have checked out in `expressots` stays as it is:

```sh
git -C expressots fetch https://github.com/expressots/expressots eb2a4c3512662c5571ba61be7c747ef75bd3a096 4f31fca9143e84e1ffcf95c030350a20c66b9d83 76812029ed5a23cd9f0dd907529ac3d969f08e77
git -C expressots worktree add --detach ../expressots-v5-main eb2a4c3512662c5571ba61be7c747ef75bd3a096
git -C expressots worktree add --detach ../expressots-v5-t3 4f31fca9143e84e1ffcf95c030350a20c66b9d83
git -C expressots worktree add --detach ../expressots-v5-t4 76812029ed5a23cd9f0dd907529ac3d969f08e77
(cd expressots-v5-main && pnpm install --frozen-lockfile)
(cd expressots-v5-t3 && pnpm install --frozen-lockfile)
(cd expressots-v5-t4 && pnpm install --frozen-lockfile)
```

T1 and T2 change only the template, so they need no checkout: they run on the install of `v5-main`.

**2. Set the names** the later blocks use. In a new terminal, go to `benchmark` and paste the last three lines again:

```sh
cd benchmark
export DISABLE_AUTOUPDATER=1
F=v5-main,v5-main-t1,v5-main-t2,v5-main-t3,v5-main-t4
REPOS=(--repo v5-main=../expressots-v5-main --repo v5-main-t3=../expressots-v5-t3 --repo v5-main-t4=../expressots-v5-t4)
```

**3. Check everything, for free.** `none` must fail every task and `reference` must pass every one. The first command also builds and installs the three checkouts, and must say for T3 and T4 that they have the same versions of all other packages as `v5-main`. Allow 20 minutes for the block:

```sh
node agent/harness/run.ts --framework "$F" "${REPOS[@]}" --task build --agent none --dry-run
node agent/harness/run.ts --framework "$F" "${REPOS[@]}" --task build --agent reference --dry-run --npm-test
npm run agent:test
```

**4. See the plan,** still for free. It must say `0 of 125 runs are recorded, 125 to do.`:

```sh
node agent/harness/run.ts --series v5-t1-t4 --rounds 5 --framework "$F" "${REPOS[@]}" --task build --agent claude --model claude-sonnet-5-5 --plan
```

**5. The paid runs:** the same command without `--plan`. Expect [about $15 and an hour and 40 minutes](#what-it-costs):

```sh
node agent/harness/run.ts --series v5-t1-t4 --rounds 5 --framework "$F" "${REPOS[@]}" --task build --agent claude --model claude-sonnet-5-5
```

**6. The report,** written to `agent/results/summary.md`:

```sh
node agent/harness/report.ts
```

**7. Clean up,** when the series is complete and you have looked at the workspaces you want to see. This removes the worktrees, their installs and all workspaces of runs. The results stay:

```sh
git -C ../expressots worktree remove --force ../expressots-v5-main
git -C ../expressots worktree remove --force ../expressots-v5-t3
git -C ../expressots worktree remove --force ../expressots-v5-t4
rm -rf agent/.cache/runs agent/.cache/frameworks/v5-main agent/.cache/frameworks/v5-main-t3 agent/.cache/frameworks/v5-main-t4
```

### While it runs

- **After a stop,** give the command of step 5 again, in a new terminal after the three lines of step 2. It counts the runs of the series in `agent/results/runs/` and goes on with the rest; `--plan` shows what that is. A run you interrupt is not recorded and is done again. If the agent itself ends with an error, such as a used-up limit, the command stops and does not record that run.
- **What must stay the same in a series:** the agent, its version, the model, the sandbox, the prompts, with [what the harness adds to them](#what-the-agent-can-see), and the installed framework. The command refuses to go on when one of them changed. `DISABLE_AUTOUPDATER=1` keeps Claude Code from updating itself between two runs. So keep the worktrees and `agent/.cache/frameworks` until the series is complete. Do not change a guidance file or a starting project during a series either: that is not detected.
- **Order.** In a round, the frameworks run a task one after the other before the next task begins, so what is compared is minutes apart. Which framework goes first moves on by one with each task and each round. What drifts during the session therefore falls on all of them alike.
- **Disk.** Every run leaves its workspace, about 160 MB, in `agent/.cache/runs/`: 20 GB for 125 runs, and 8 GB for the 50 dry runs of step 3. The harness does not read them afterwards. The three worktrees take about 2 GB.
- **The model is pinned** with its full name. An alias such as `sonnet` may name a newer model from one day to the next, and then two halves of a series would measure two models. `claude-sonnet-5-5` is the model of the recorded v5 and Express runs, so the cost below comes from it too.

### What differs between the entries

To see what an agent gets with a variant and not with the baseline, compare the workspaces of the dry runs, and the installs. In `benchmark`, after step 3:

```sh
latest() { ls -d agent/.cache/runs/*-"$1"-none-build-orders-1 | tail -n 1; }
for V in t1 t2 t3 t4; do diff -r --exclude .git --exclude node_modules "$(latest v5-main)" "$(latest v5-main-$V)"; done
for V in t3 t4; do diff -rq agent/.cache/frameworks/v5-main/node_modules agent/.cache/frameworks/v5-main-$V/node_modules; done
```

| Variant | What differs from `v5-main` |
| --- | --- |
| T1 | `AGENTS.md` |
| T2 | `AGENTS.md`, and the `test` script in `package.json` |
| T3 | `AGENTS.md` (the line "Who is calling"). In `@expressots/core`: `next/app` with its types, the types of `next/auth`, `README.md` and `llms.txt` |
| T4 | `AGENTS.md` (the line "A module"). In `@expressots/core`: `next/app` with its types, `README.md` and `llms.txt` |

Other differences of T3 and T4 come from the way they are installed, not from their change:

- `package.json` and the lockfile name the packed tarballs, so they hold another folder (`expressots-v5-t3` for `expressots-v5-main`) and other hashes.
- The packing writes the dependencies on `@expressots` packages in a `package.json` in an order that varies from one build to the next, so such a file of `@expressots/core` may differ in the order of two lines.
- On Linux, npm may add `@unrs/resolver-binding-linux-x64-musl` to an install made from a lockfile. It is the file resolver of jest for another C library, beside the one that is used, and is not loaded.

### Reading the result

- **T4 is told in one place and not in others.** The guidance has the new sentence, but its line on this project still says "A new feature gets its own folder and module", its row for EXP4002 still names a module as the fix, and so does the message of EXP4002. `expressots g controller` still writes a module. #1164 changes none of them, so the benchmark does not either. An agent that follows them does not use the change, and T4 may then look weaker than the API is.
- **Its example is also part of a task.** The sentence of #1164 names a `HealthController`, and `build-admin-delete` asks for a health route. The text is the pull request's, not the benchmark's, but read T4's result on that task with it in mind.
- **T3 can show on one task.** Of the five, only `build-admin-delete` needs `authenticate`. `build-api-key-guard` could use it, but not naturally: a wrong key must get 403, so the function would have to report the caller with a wrong key as a known one. A difference on the other tasks is the longer guidance, or chance. The rule below asks for four tasks of five, or for whole rounds apart, so T3 can be useful and still not pass it: look at its row for `build-admin-delete`.
- **See whether the change was used** before you put a result down to it: `src/app.ts` in the workspaces of the runs shows it. That is lost with the clean-up.

### Runs from before the `.gitignore`

`base-v5-preview` had no `.gitignore` until 23 December 2026. It now has the one of the 4.6.0 template. Without it, all of `node_modules` (about 14,500 files) was committed in each v5 workspace, and a search that respects `.gitignore` went through it. The other starting projects have one.

- **Runs of any v5 preview entry from before it are not comparable with later ones.** Those are the 15 runs of `v5-preview-local` of 22 December 2026. They stay as recorded.
- **The ratio to Express (1.55 times the turns, 1.76 times the tokens) rests on those runs.** Run Express again, in one series with the v5 preview, before quoting a new one. The cheapest way is to add it to the series above, before its first run, where it shares the baseline's runs. After step 2:

    ```sh
    F="$F,express-5.2"
    ```

    The ratio is then that of `main`, not of the release: for the release, run `v5-preview-4.6.0,express-5.2` in a series of its own.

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

Five rounds are therefore $2.86 for each framework. The guidance of 4.6.0 is 4 KB longer than the one of those runs, which adds less than $0.01 to a run, so expect about **$3 for each entry: $15 for the baseline and the four variants**. That is five entries, five rounds and five tasks: 125 runs, about an hour and 40 minutes. Single runs of one task differed by up to 25% in cost. Those runs are from before the `.gitignore`, so take this as an estimate; it was not measured on the present starting project.

### The rule

The report applies it to each variant that has a baseline in the same series: a variant is kept if a whole round (the turns of all five tasks) takes it fewer turns with ranges that do not overlap, or if its median is lower than the baseline's on four of the five tasks. With fewer than five runs of a task on either side it says "not enough runs". A run that ran out of time has no turns and does not count for this; add a round with `--rounds 6`.

### Adding another change

1. **Take its commit and the commit it starts from.** Everything a checkout has besides its change is measured too, so the baseline has to be the commit the branch starts from: `git merge-base <commit> origin/main` names it. T3 and T4 both start from the commit of `v5-main`. Do not put a branch of `main` on the tag `v4.6.0` instead: the change would be measured on code it was not written for, and would share no baseline with the others. For a branch from another commit, add a baseline at that commit, or rebase the branch.
2. **Add the entry.** One that changes only guidance or scripts is like `v5-main-t1` or `v5-main-t2`. One that changes the framework's code has `source` `local`, and a worktree and a `--repo` of its own: packing one label removes the tarballs of another from the same checkout. Everything else comes from the baseline:

    ```json
    "v5-main-t3": {
        "variantOf": "v5-main",
        "source": "local",
        "solution": "solution.v5-main-t3",
        "guidance": "AGENTS.v5-main.t3.md"
    }
    ```

3. **Write its guidance:** a copy of `AGENTS.v5-preview.md` with exactly the lines changed that the branch changes in the starter's `AGENTS.md`: `templates/starter/AGENTS.md`, or `templates/v5-preview/AGENTS.md` at a commit from before the rename. Take them from its diff. Without them the agent does not learn of the change, and with more of them the run measures something that would not ship.
4. **Write solutions that use the change,** in `tasks/<task>/<solution>/`, for the tasks where it applies. A task without that folder uses the baseline's known fix. They prove that the installed build has the change, which holds only if they fail on the baseline: add the folder to `harness/test/solutions.test.ts`, which checks that. Leave the starting project as it is, and give labels and folders names that say nothing of the change, because the agent can see them.
5. **Check it and run it** as above, in a series that has the baseline: runs of another day do not compare.

**When the cache holds an older install.** Installs are in `agent/.cache/frameworks/<label>`. A `local` one is made again by itself when its checkout is at another commit. One from npm is made once and never again, so after a change to its `version`, or to the `package.json` of its starting project, delete that folder and run any dry run. `installed.json` in it says what is installed. A variant with an install of its own is installed again when its baseline's lockfile changed. Do none of this during a series. T1 and T2 have no folder of their own: they use their baseline's.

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

The agent sees the system, read-only, and of the home folder only its workspace, its own sign-in, and the Node installation. It cannot read this repository, so not the hidden checks and the reference fixes, and not a checkout of the framework's source. There are two ways to do that, and `--sandbox bubblewrap` or `--sandbox landlock` chooses one. Without the option, the harness tries bubblewrap and then Landlock, takes the first that works, and refuses when neither does.

- **[bubblewrap](https://github.com/containers/bubblewrap)** gives the agent a file system of its own, in which the rest is not there, with a private `/tmp` and its own process tree. It has to be installed, and needs user namespaces, which some servers and containers turn off.
- **[Landlock](https://docs.kernel.org/userspace-api/landlock.html)** is part of Linux and needs only `python3`. Use Linux 6.2 or later: before that, Landlock does not stop a program from emptying a file outside. [`harness/landlock.py`](harness/landlock.py) takes the rights away before it starts the agent. It works on x86_64 and aarch64, and starts nothing on other machines.

What differs under Landlock:

- What is outside is **denied instead of invisible**: the agent can learn that a file exists, but not read, list or change it. That includes `/tmp`. Its temporary folder is another one, named in `TMPDIR`, so a command that writes to `/tmp` by name fails, which can cost the agent a turn. So that no run loses one by chance, the harness adds one sentence to the prompt, the same for every framework and task: "Temporary files go in $TMPDIR; /tmp is not writable." Under bubblewrap and without a sandbox it adds nothing. The `prompts` of a run covers the sentence, so runs that had it are told apart from Landlock runs from before it: the report does not mix them, and a series begun without it does not go on. Here-documents in zsh, which does not follow `TMPDIR`, are sent there with `TMPPREFIX`.
- It has **no process tree of its own**: it sees that other processes run, their command lines and status, and how many files they have open, but not their environment, folder or memory, nor which files those are or what is in them. When a run ends, all the agent started is ended with it.
- It can **signal only what it started itself**. Landlock does that from its version 6 on, so on every version the launcher adds a seccomp filter: a system call that signals another process, or changes its limits or priority, waits until the launcher has said whether that process was started inside. For the harness, the launcher and everything else outside, the answer is "Operation not permitted". `kill -1`, which means every process, is always refused, and `pidfd_send_signal` does not exist inside, where programs use `kill` instead.
- It gets **a home folder of its own for each run**, with a copy of its sign-in, and a short list of environment variables instead of all. A sign-in the run renewed is brought back, and the folder is deleted.

**The network is open in both,** and so are Unix sockets that the user running the benchmark may use. Where that user can reach a Docker socket, an agent could get out through it, so do not run the benchmark there with an agent you do not trust. The same goes for any service that ends or starts programs when asked, such as the user's systemd. Memory, processor time and disk space are shared too: an agent that uses them up can harm programs outside without a signal.

Each run records in `sandbox` which of the two it was; runs without that field used bubblewrap. A series does not mix them.

It is started with none of the settings, memory or tool servers of the person running the benchmark, so two people measuring the same agent measure the same thing.

`--no-sandbox` runs it unconfined. Use it to try the harness on a system where neither works, not for results: unconfined, an agent can read the checks.

## What is recorded

One JSON file per run in `results/runs/`. `node agent/harness/report.ts` summarises them into `results/summary.md`, and compares each variant with its baseline.

- **Passed:** the project compiles and the hidden check passes in every mode the task names.
- **Turns:** as the agent counts them. Claude Code counts each tool call and the final answer, so two calls made in one answer are two turns.
- **Tokens:** everything the model read and wrote, cached input included. Output tokens are listed separately.
- **Time and cost:** as the agent reports them.

A run of Claude Code also has a `trace`, which says what the agent did on the way:

- `trace.calls`: each tool call in order, with the tool, a summary of its input (the file path, the pattern, or the command, at most 200 characters), the size of its result in characters, whether it failed, and the request to the model it came from. A call that failed also has `answer`, the first 200 characters of what the tool returned, which says why. Runs from before that field have only `error`. A command that fails in the background, such as `(npm start >/tmp/log &)`, does not count as failed for Claude Code, so it has no `answer`.
- `trace.requests`: the tokens of each request to the model, in order.

The report turns it into a table of tool calls by task and framework. Runs recorded before the trace existed are left out of that table. Codex runs have no trace.

A trace holds no file contents and no tool output, except in the `answer` of a call that failed. In commands, the bodies of here-documents, the values of `NAME=value` assignments, and anything that looks like a token or a password are replaced by `…`, and an `answer` is treated in the same way. That is done by pattern, so look over new results before publishing them.

What the agent printed is kept in `.cache/transcripts/` on the machine that ran it and is not committed: it can contain paths, account details and everything the agent read.

A harness that is stopped with Ctrl+C, SIGTERM or SIGHUP says by which signal, in which run and how long after it began. That run is not recorded, but what the agent had printed until then is kept in the same folder. SIGKILL leaves no time for either.

## Limits

- **Nine tasks, two families.** Upgrade tasks, and the same tasks on other frameworks, are planned and not written.
- **Small samples.** Each summary says how many runs it rests on. Three runs show a direction, not a measurement to two digits.
- **One starting project.** It is small. A mistake is easier to find in it than in a real codebase.
- **The guidance file differs by version, on purpose.** What `expressots new` writes into `AGENTS.md` is part of a release. The benchmark measures the release as a person would get it, not the library alone.
- **Agents change.** A result belongs to the agent version and model named in it.
