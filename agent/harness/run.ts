// Run tasks: node agent/harness/run.ts --framework 4.3.1 --agent claude --task all --runs 3
//
// For each framework, task and repetition: build a fresh workspace, let
// the agent work in it, then score what it left. One JSON file per run.
//
// With --rounds the frameworks take turns instead of running one after the
// other, and the same command goes on where an earlier one stopped.

import * as fs from "node:fs";
import * as path from "node:path";
import { parseArgs } from "node:util";
import { agents } from "./agents.ts";
import { type Framework, prepareFrameworks, solutionFor } from "./frameworks.ts";
import { CACHE, RESULTS, STOP_SIGNALS, exitBy, readJson, sh, writeJson } from "./lib.ts";
import { type SeriesRun, remaining, schedule, seriesConflict, unusable } from "./rounds.ts";
import { type Sandbox, chooseSandbox, tryProgram } from "./sandbox.ts";
import { npmTest, score } from "./score.ts";
import { type Task, loadTasks, promptsId } from "./tasks.ts";
import { changedFiles, createWorkspace } from "./workspace.ts";

const { values } = parseArgs({
    options: {
        framework: { type: "string" },
        agent: { type: "string", default: "reference" },
        model: { type: "string" },
        task: { type: "string", default: "all" },
        runs: { type: "string", default: "1" },
        rounds: { type: "string" },
        series: { type: "string" },
        plan: { type: "boolean", default: false },
        repo: { type: "string", multiple: true, default: [] },
        timeout: { type: "string", default: "900" },
        sandbox: { type: "string" },
        "no-sandbox": { type: "boolean", default: false },
        "dry-run": { type: "boolean", default: false },
        "npm-test": { type: "boolean", default: false },
    },
});

function refuse(message: string): never {
    console.error(message);
    process.exit(2);
}

if (!values.framework) {
    refuse(
        "Usage: node agent/harness/run.ts --framework <label>[,<label>] [--agent <name>] [--model <name>] " +
            "[--task all|<id>[,<id>]] [--runs <n> | --rounds <n> --series <name> [--plan]] " +
            "[--repo [<label>=]<expressots checkout>]... [--timeout <seconds>] " +
            "[--sandbox bubblewrap|landlock | --no-sandbox] [--dry-run] [--npm-test]",
    );
}

const agent = agents[values.agent!];
if (!agent) refuse(`Unknown agent "${values.agent}". Known: ${Object.keys(agents).join(", ")}`);

const realAgent = agent.name !== "none" && agent.name !== "reference";
if (values.sandbox !== undefined && values["no-sandbox"]) refuse("Pass --sandbox or --no-sandbox, not both.");
if (values.sandbox !== undefined && !realAgent) refuse(`--sandbox goes with an agent that runs. "${agent.name}" does not.`);
/** The checkouts of the framework, which the agent must not see. */
const checkouts = values.repo.map((repo) => path.resolve(repo.slice(repo.indexOf("=") + 1)));
let sandbox: Sandbox | undefined;
if (realAgent && !values["no-sandbox"]) {
    try {
        sandbox = chooseSandbox(values.sandbox);
    } catch (error) {
        refuse((error as Error).message);
    }
}
if (sandbox === "landlock") {
    const problem = tryProgram(agent.name, checkouts);
    if (problem) refuse(`${agent.name} does not start when it is confined with Landlock: ${problem}`);
}
if (values["npm-test"] && agent.name !== "reference") {
    refuse("--npm-test runs `npm test` on the known fixes, so it goes with --agent reference.");
}

const runs = Number(values.runs);
const rounds = values.rounds === undefined ? undefined : Number(values.rounds);
// A dry run records nothing: it is for checking the tasks themselves.
const record = !values["dry-run"];
if (rounds !== undefined) {
    if (!Number.isInteger(rounds) || rounds < 1) refuse("--rounds takes a whole number from 1.");
    if (record && !/^[\w.-]+$/.test(values.series ?? "")) {
        refuse("--rounds needs --series <name>: the runs of a series are compared with each other, and counted to go on.");
    }
    // An alias such as "sonnet" may name another model halfway through.
    if (realAgent && !/\d/.test(values.model ?? "")) {
        refuse("--rounds needs --model with a full name, such as claude-sonnet-5-5, not an alias.");
    }
} else if (values.series !== undefined || values.plan) {
    refuse("--series and --plan go with --rounds.");
}

const tasks = loadTasks(values.task);
const frameworks = prepareFrameworks(values.framework.split(","), { repos: values.repo, allowDirty: !record });
const harnessCommit =
    sh("git", ["rev-parse", "--short", "HEAD"], { cwd: import.meta.dirname }).stdout.trim() || "uncommitted";
const agentVersion = agent.version();
const prompts = promptsId(loadTasks(), sandbox);
if (realAgent) console.log(sandbox ? `The agent is confined with ${sandbox}.` : "The agent is not confined.");

let attempts = 0;
let failures = 0;

/** Keep what the agent printed. Returns where, or undefined when there is nothing to keep. */
function keepTranscript(runId: string, raw: string): string | undefined {
    if (!record || !raw) return undefined;
    const file = path.join(CACHE, "transcripts", `${runId}.txt`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, raw);
    return file;
}

/** The run that is going on, for saying where the harness was stopped. */
let current: { runId: string; since: number; agentRuns: boolean } | undefined;

/** Say what stopped the harness, and where. */
function sayStopped(signal: NodeJS.Signals, transcript?: string): void {
    const where = current
        ? `in ${current.runId}, ${Math.round((Date.now() - current.since) / 1000)}s after it began` +
          `${current.agentRuns ? "" : ", while the agent was not running"}. This run is not recorded.`
        : "between two runs.";
    const kept = transcript ? ` What the agent had printed is in ${path.relative(process.cwd(), transcript)}.` : "";
    console.error(`Stopped by ${signal} ${where}${kept}`);
}

/** While the agent runs, it is ended first: see `onInterrupt` below. */
function stopped(signal: NodeJS.Signals): void {
    if (current?.agentRuns) return;
    sayStopped(signal);
    exitBy(signal);
}

/** One run. Returns why it does not count, when --rounds has to stop over it. */
async function attempt(framework: Framework, task: Task, n: number): Promise<string | undefined> {
    const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\..*/, "Z");
    const runId = `${stamp}-${framework.label}-${agent.name}-${task.id}-${n}`;
    current = { runId, since: Date.now(), agentRuns: false };
    const workspace = createWorkspace(framework, task, runId);

    current.agentRuns = realAgent;
    const outcome = await agent.run({
        workspace,
        task,
        model: values.model,
        timeoutMs: Number(values.timeout) * 1000,
        sandbox,
        readable: framework.readable,
        hidden: checkouts,
        solutionDir: solutionFor(framework, task)!,
        onInterrupt: (signal, raw) => sayStopped(signal, keepTranscript(runId, raw)),
    });
    current.agentRuns = false;
    keepTranscript(runId, outcome.raw);
    if (rounds !== undefined && realAgent) {
        const problem = unusable(outcome, values.model!);
        if (problem) return `${runId}: ${problem}`;
    }

    const changed = changedFiles(workspace);
    const result = await score(workspace, task, framework);
    const tested = values["npm-test"] ? npmTest(workspace, task) : undefined;
    const pass = result.pass && tested === undefined;
    // Ctrl+C also ends the programs that score the run. This lets it arrive
    // here before their failure is recorded as the agent's.
    await new Promise((resolve) => setTimeout(resolve, 20));
    current = undefined;
    attempts++;
    if (!pass) failures++;

    if (record) {
        writeJson(path.join(RESULTS, "runs", `${runId}.json`), {
            id: runId,
            task: task.id,
            family: task.family,
            series: values.series,
            prompts,
            framework: { label: framework.label, ...framework.resolved },
            agent: { name: agent.name, version: agentVersion, model: outcome.model ?? values.model },
            sandboxed: sandbox !== undefined,
            sandbox,
            startedAt: stamp,
            pass: result.pass,
            compiles: result.compiles,
            checks: result.checks,
            agentExit: outcome.exitStatus,
            timedOut: outcome.timedOut,
            durationMs: outcome.durationMs,
            turns: outcome.turns,
            tokens: outcome.tokens,
            costUsd: outcome.costUsd,
            trace: outcome.trace,
            filesChanged: changed.filter((file) => !file.startsWith("dist/")),
            harness: harnessCommit,
        });
    }

    const tokens = outcome.tokens
        ? `  ${outcome.tokens.input + outcome.tokens.output + outcome.tokens.cacheRead + outcome.tokens.cacheWrite} tokens`
        : "";
    const reasons = [
        ...(result.compiles ? [] : ["does not compile"]),
        ...result.checks.filter((check) => !check.pass).map((check) => `${check.mode}: ${check.detail}`),
        ...(tested === undefined ? [] : [tested]),
    ];
    console.log(
        `${pass ? "PASS" : "FAIL"}  ${framework.label}  ${agent.name}  ${task.id}  #${n}` +
            `${outcome.turns !== undefined ? `  ${outcome.turns} turns` : ""}${tokens}` +
            `${outcome.durationMs ? `  ${Math.round(outcome.durationMs / 1000)}s` : ""}` +
            `${pass ? "" : `  (${reasons.join("; ")})`}`,
    );
    return undefined;
}

/** Every framework runs every task once a round, from where the series is. */
async function runRounds(count: number): Promise<void> {
    const missing = frameworks.flatMap((framework) =>
        tasks.filter((task) => !solutionFor(framework, task)).map((task) => `${framework.label} on ${task.id}`),
    );
    if (missing.length > 0) refuse(`No known fix, so these cannot run in rounds: ${missing.join(", ")}`);

    const dir = path.join(RESULTS, "runs");
    const recorded =
        record && fs.existsSync(dir)
            ? fs
                  .readdirSync(dir)
                  .filter((name) => name.endsWith(".json"))
                  .map((name) => readJson<SeriesRun>(path.join(dir, name)))
                  .filter((run) => run.series === values.series)
            : [];
    const conflict = seriesConflict(recorded, {
        agent: agent.name,
        version: agentVersion,
        model: values.model,
        sandbox,
        prompts,
        frameworks: frameworks.map(({ label, resolved }) => ({ label, ...resolved })),
    });
    if (conflict) {
        refuse(`The series "${values.series}" cannot go on: ${conflict}. Go back to that, or begin a series with another name.`);
    }

    const slots = schedule(
        frameworks.map(({ label }) => label),
        tasks.map(({ id }) => id),
        count,
    );
    const left = remaining(slots, recorded);
    console.log(`${slots.length - left.length} of ${slots.length} runs are recorded, ${left.length} to do.`);
    for (const slot of left) {
        if (values.plan) {
            console.log(`round ${slot.round}  ${slot.task}  ${slot.framework}`);
            continue;
        }
        const problem = await attempt(
            frameworks.find(({ label }) => label === slot.framework)!,
            tasks.find(({ id }) => id === slot.task)!,
            slot.round,
        );
        if (problem) {
            console.error(
                `Stopped, and this run is not recorded. ${problem}.\n` +
                    "What the agent printed is in agent/.cache/transcripts/. The same command goes on from here.",
            );
            process.exit(1);
        }
    }
}

for (const signal of STOP_SIGNALS) process.on(signal, stopped);

if (rounds !== undefined) {
    await runRounds(rounds);
    if (values.plan) process.exit(0);
} else {
    for (const framework of frameworks) {
        for (const task of tasks) {
            // A task is written for a framework's style when it has a known fix
            // for it. The recovery tasks plant v4 mistakes, so they have none for
            // a prototype.
            if (!solutionFor(framework, task)) {
                console.log(`SKIP  ${framework.label}  ${task.id}  (no ${framework.solutions.join("/ or ")}/ for this framework)`);
                continue;
            }
            for (let n = 1; n <= runs; n++) await attempt(framework, task, n);
        }
    }
}

// `none` is expected to fail every task and `reference` to pass every
// task. The exit status says whether that held.
if (agent.name === "none") process.exit(failures === attempts ? 0 : 1);
if (agent.name === "reference") process.exit(failures === 0 ? 0 : 1);
