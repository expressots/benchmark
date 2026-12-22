// The part of the report that says what the agent did: tool calls by task
// and framework, from the runs that recorded a trace.

import { groupBy, median } from "./lib.ts";
import { type Trace, commandNames } from "./trace.ts";

export interface TracedRun {
    task: string;
    framework: { label: string };
    trace?: Trace;
}

const TOP_COMMANDS = 3;
/** Always shown, in this order. Other tools follow when a run used them. */
const USUAL_TOOLS = ["Read", "Edit", "Write", "Bash", "Grep", "Glob"];

function topCommands(traces: Trace[]): string {
    const names = traces.flatMap(({ calls }) =>
        calls.filter((call) => call.tool === "Bash").flatMap((call) => commandNames(call.input)),
    );
    return (
        [...groupBy(names, (name) => name)]
            .map(([name, uses]) => ({ name, count: uses.length }))
            .sort((a, b) => b.count - a.count || (a.name < b.name ? -1 : 1))
            .slice(0, TOP_COMMANDS)
            .map(({ name, count }) => `\`${name.replace(/[`|]/g, "")}\` ×${count}`)
            .join(", ") || "-"
    );
}

/** Markdown lines, or none when no run has a trace. */
export function toolTable(runs: TracedRun[]): string[] {
    const traced = runs.filter((run) => run.trace);
    if (traced.length === 0) return [];
    const used = new Set(traced.flatMap((run) => run.trace!.calls.map((call) => call.tool)));
    const tools = [...USUAL_TOOLS, ...[...used].filter((tool) => !USUAL_TOOLS.includes(tool)).sort()];

    const head = ["Task", "Framework", "Runs", "Requests", ...tools, "Failed", "Most common Bash commands"];
    const lines = [
        "What the agent did, by task. Requests to the model, calls of each tool and failed calls are medians over " +
            "the runs; commands are counted over all of them.",
        "",
        `| ${head.join(" | ")} |`,
        `| ${head.map(() => "---").join(" | ")} |`,
    ];
    for (const [task, ofTask] of [...groupBy(traced, (run) => run.task)].sort()) {
        for (const [framework, group] of [...groupBy(ofTask, (run) => run.framework.label)].sort()) {
            const traces = group.map((run) => run.trace!);
            const medianCalls = (counts: (call: Trace["calls"][number]) => boolean) =>
                median(traces.map(({ calls }) => calls.filter(counts).length));
            const cells = [
                task,
                framework,
                group.length,
                median(traces.map(({ requests }) => requests.length)),
                ...tools.map((tool) => medianCalls((call) => call.tool === tool)),
                medianCalls((call) => call.error === true),
                topCommands(traces),
            ];
            lines.push(`| ${cells.join(" | ")} |`);
        }
    }
    return [...lines, ""];
}
