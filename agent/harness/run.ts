// Run tasks: node agent/harness/run.ts --framework 4.3.1 --agent claude --task all --runs 3
//
// For each framework, task and repetition: build a fresh workspace, let
// the agent work in it, then score what it left. One JSON file per run.

import * as fs from "node:fs";
import * as path from "node:path";
import { parseArgs } from "node:util";
import { agents } from "./agents.ts";
import { prepareFramework } from "./frameworks.ts";
import { CACHE, RESULTS, sh, writeJson } from "./lib.ts";
import { score } from "./score.ts";
import { loadTasks } from "./tasks.ts";
import { changedFiles, createWorkspace } from "./workspace.ts";

const { values } = parseArgs({
    options: {
        framework: { type: "string" },
        agent: { type: "string", default: "reference" },
        model: { type: "string" },
        task: { type: "string", default: "all" },
        runs: { type: "string", default: "1" },
        repo: { type: "string" },
        timeout: { type: "string", default: "900" },
        "no-sandbox": { type: "boolean", default: false },
        "dry-run": { type: "boolean", default: false },
    },
});

if (!values.framework) {
    console.error(
        "Usage: node agent/harness/run.ts --framework <label>[,<label>] [--agent <name>] [--model <name>] " +
            "[--task all|<id>[,<id>]] [--runs <n>] [--repo <expressots checkout>] [--timeout <seconds>] " +
            "[--no-sandbox] [--dry-run]",
    );
    process.exit(2);
}

const agent = agents[values.agent!];
if (!agent) {
    console.error(`Unknown agent "${values.agent}". Known: ${Object.keys(agents).join(", ")}`);
    process.exit(2);
}

const realAgent = agent.name !== "none" && agent.name !== "reference";
const sandbox = realAgent && !values["no-sandbox"];
if (sandbox && sh("bwrap", ["--version"]).status !== 0) {
    console.error(
        "bubblewrap (bwrap) is not installed. Install it, or pass --no-sandbox to let the agent run unconfined.",
    );
    process.exit(2);
}

const tasks = loadTasks(values.task);
const runs = Number(values.runs);
// A dry run records nothing: it is for checking the tasks themselves.
const record = !values["dry-run"];
const frameworks = values.framework
    .split(",")
    .map((label) => prepareFramework(label, { repo: values.repo, allowDirty: !record }));
const harnessCommit =
    sh("git", ["rev-parse", "--short", "HEAD"], { cwd: import.meta.dirname }).stdout.trim() || "uncommitted";
const agentVersion = agent.version();

let failures = 0;

for (const framework of frameworks) {
    for (const task of tasks) {
        // A task is written for a framework's style when it has a known fix
        // for it. The recovery tasks plant v4 mistakes, so they have none for
        // a prototype.
        if (!fs.existsSync(path.join(task.dir, framework.solution))) {
            console.log(`SKIP  ${framework.label}  ${task.id}  (no ${framework.solution}/ for this framework)`);
            continue;
        }
        for (let n = 1; n <= runs; n++) {
            const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\..*/, "Z");
            const runId = `${stamp}-${framework.label}-${agent.name}-${task.id}-${n}`;
            const workspace = createWorkspace(framework, task, runId);

            const outcome = await agent.run({
                workspace,
                task,
                model: values.model,
                timeoutMs: Number(values.timeout) * 1000,
                sandbox,
                readable: framework.readable,
                solution: framework.solution,
            });
            const changed = changedFiles(workspace);
            const result = await score(workspace, task, framework);
            if (!result.pass) failures++;

            if (record) {
                writeJson(path.join(RESULTS, "runs", `${runId}.json`), {
                    id: runId,
                    task: task.id,
                    family: task.family,
                    framework: { label: framework.label, ...framework.resolved },
                    agent: { name: agent.name, version: agentVersion, model: outcome.model ?? values.model },
                    sandboxed: sandbox,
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
                if (outcome.raw) {
                    const transcripts = path.join(CACHE, "transcripts");
                    fs.mkdirSync(transcripts, { recursive: true });
                    fs.writeFileSync(path.join(transcripts, `${runId}.txt`), outcome.raw);
                }
            }

            const tokens = outcome.tokens
                ? `  ${outcome.tokens.input + outcome.tokens.output + outcome.tokens.cacheRead + outcome.tokens.cacheWrite} tokens`
                : "";
            const reasons = result.checks
                .filter((check) => !check.pass)
                .map((check) => `${check.mode}: ${check.detail}`)
                .join("; ");
            const why = result.pass ? "" : `  (${result.compiles ? "" : "does not compile; "}${reasons})`;
            console.log(
                `${result.pass ? "PASS" : "FAIL"}  ${framework.label}  ${agent.name}  ${task.id}  #${n}` +
                    `${outcome.turns !== undefined ? `  ${outcome.turns} turns` : ""}${tokens}` +
                    `${outcome.durationMs ? `  ${Math.round(outcome.durationMs / 1000)}s` : ""}${why}`,
            );
        }
    }
}

// `none` is expected to fail every task and `reference` to pass every
// task. The exit status says whether that held.
const attempts =
    runs *
    frameworks.reduce(
        (total, framework) =>
            total + tasks.filter((task) => fs.existsSync(path.join(task.dir, framework.solution))).length,
        0,
    );
if (agent.name === "none") process.exit(failures === attempts ? 0 : 1);
if (agent.name === "reference") process.exit(failures === 0 ? 0 : 1);
