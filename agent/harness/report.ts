// Summarise the recorded runs: node agent/harness/report.ts
//
// Reads results/runs/*.json and writes results/summary.md.

import * as fs from "node:fs";
import * as path from "node:path";
import { readFrameworks } from "./frameworks.ts";
import { RESULTS, groupBy, median, readJson } from "./lib.ts";
import { toolTable } from "./tool-table.ts";
import type { Trace } from "./trace.ts";
import { variantReport } from "./variants.ts";
import { versusReport } from "./versus.ts";

interface Run {
    task: string;
    framework: { label: string; core: string; commit?: string };
    agent: { name: string; version: string; model?: string };
    startedAt: string;
    /** The series of rounds it belongs to, when it was run with --rounds. */
    series?: string;
    /** What the agent was told (`promptsId`). None in runs from before 27 December 2026. */
    prompts?: string;
    pass: boolean;
    durationMs: number;
    turns?: number;
    tokens?: { input: number; output: number; cacheRead: number; cacheWrite: number };
    costUsd?: number;
    trace?: Trace;
}

const dir = path.join(RESULTS, "runs");
const runs = fs.existsSync(dir)
    ? fs
          .readdirSync(dir)
          .filter((name) => name.endsWith(".json"))
          .map((name) => readJson<Run>(path.join(dir, name)))
    : [];
const measured = runs.filter((run) => run.agent.name !== "none" && run.agent.name !== "reference");

const total = (run: Run): number | undefined =>
    run.tokens ? run.tokens.input + run.tokens.output + run.tokens.cacheRead + run.tokens.cacheWrite : undefined;
const defined = (values: Array<number | undefined>): number[] =>
    values.filter((value): value is number => value !== undefined);
const show = (value: number | undefined, unit = ""): string =>
    value === undefined ? "-" : `${value.toLocaleString("en-US")}${unit}`;

function row(label: string[], group: Run[]): string {
    const passed = group.filter((run) => run.pass).length;
    const cost = defined(group.map((run) => run.costUsd));
    return `| ${[
        ...label,
        `${passed} of ${group.length}`,
        show(median(defined(group.map((run) => run.turns)))),
        show(median(defined(group.map(total)))),
        show(median(defined(group.map((run) => run.tokens?.output)))),
        show(median(group.map((run) => Math.round(run.durationMs / 1000))), " s"),
        cost.length ? `$${(cost.reduce((a, b) => a + b, 0) / cost.length).toFixed(2)}` : "-",
    ].join(" | ")} |`;
}

/** Each variant's baseline, by label. */
const baselines = Object.fromEntries(
    Object.entries(readFrameworks()).flatMap(([label, record]) =>
        "variantOf" in record ? [[label, record.variantOf]] : [],
    ),
);

const lines: string[] = ["# Agent benchmark results", ""];
if (measured.length === 0) {
    lines.push("No agent runs are recorded yet.");
} else {
    const head = "Passed | Turns | Tokens | Output tokens | Time | Cost per run |";
    const rule = "--- | --- | --- | --- | --- | --- |";
    // Every figure is within one section, so none mixes runs that were told different things.
    const byAgent = groupBy(
        measured,
        (run) =>
            `${run.agent.name} (${run.agent.model ?? "default model"}, ${run.agent.version})` +
            (run.prompts ? `, prompts ${run.prompts}` : ""),
    );
    for (const [agentKey, ofAgent] of byAgent) {
        lines.push(`## ${agentKey}`, "");
        lines.push("Every task together. Turns, tokens and time are medians over the runs; cost is the mean.", "");
        lines.push(`| Framework | ${head}`, `| --- | ${rule}`);
        for (const [framework, group] of [...groupBy(ofAgent, (run) => run.framework.label)].sort()) {
            lines.push(row([framework], group));
        }
        lines.push("", "By task:", "", `| Task | Framework | ${head}`, `| --- | --- | ${rule}`);
        for (const [task, ofTask] of [...groupBy(ofAgent, (run) => run.task)].sort()) {
            for (const [framework, group] of [...groupBy(ofTask, (run) => run.framework.label)].sort()) {
                lines.push(row([task, framework], group));
            }
        }
        lines.push("", ...versusReport(ofAgent), ...variantReport(ofAgent, baselines), ...toolTable(ofAgent));
    }
    lines.push(
        "Tokens are everything the model read and wrote in the run, cached input included. " +
            "Turns are counted by the agent itself, so they compare across frameworks for one agent and not across agents.",
    );
}

fs.mkdirSync(RESULTS, { recursive: true });
fs.writeFileSync(path.join(RESULTS, "summary.md"), lines.join("\n") + "\n");
console.log(lines.join("\n"));
