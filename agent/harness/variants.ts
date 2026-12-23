// The part of the report that compares variants with their baseline and
// applies the rule for keeping one.
//
// The rule (docs/design/expressots-5.md, section 4, in the framework's
// repository): a change stays only if it takes fewer turns, which means that
// the ranges of turns do not overlap or that it wins on four of five tasks.
// The ranges in it are read as those of a whole round, the turns of all five
// tasks added up. A task is won with a lower median. A tie is not a win.

import { groupBy, median } from "./lib.ts";

export interface ComparedRun {
    task: string;
    framework: { label: string } & Record<string, unknown>;
    series?: string;
    startedAt: string;
    pass: boolean;
    turns?: number;
    tokens?: { input: number; output: number; cacheRead: number; cacheWrite: number };
    costUsd?: number;
}

const TASKS = 5;
const WINS = 4;
/** Runs of each task that the rule needs, on both sides. */
const RUNS = 5;

interface Range {
    low: number;
    high: number;
}

const range = (values: number[]): Range => ({ low: Math.min(...values), high: Math.max(...values) });
const overlap = (a: Range, b: Range): boolean => a.low <= b.high && b.low <= a.high;
const sum = (values: number[]): number => values.reduce((a, b) => a + b, 0);
const defined = (values: Array<number | undefined>): number[] =>
    values.filter((value): value is number => value !== undefined);

/** A figure of each run that has it, in the order of the runs. */
type Figure = (runs: ComparedRun[]) => number[];
const turnsOf: Figure = (runs) => defined(runs.map((run) => run.turns));
const tokensOf: Figure = (runs) => defined(runs.map(({ tokens }) => tokens && sum(Object.values(tokens))));
const costOf: Figure = (runs) => defined(runs.map((run) => run.costUsd));

/** Half values matter here: 7 against 7.5 is a win, so no rounding. */
function middle(values: number[]): number {
    const sorted = [...values].sort((a, b) => a - b);
    const half = sorted.length / 2;
    return sorted.length % 2 ? sorted[Math.floor(half)] : (sorted[half - 1] + sorted[half]) / 2;
}

/** How a variant's range lies to the baseline's. */
function overlapText(baseline: number[], variant: number[]): string {
    if (baseline.length === 0 || variant.length === 0) return "-";
    const [before, after] = [range(baseline), range(variant)];
    if (overlap(before, after)) return "overlap";
    return after.high < before.low ? "apart, fewer" : "apart, more";
}

const rangeText = ({ low, high }: Range): string => (low === high ? `${low}` : `${low}–${high}`);
const turnsText = (turns: number[]): string =>
    turns.length === 0 ? "-" : `${turns.join(", ")} (${rangeText(range(turns))}, median ${middle(turns)})`;
const tokensText = (tokens: number[]): string => median(tokens)?.toLocaleString("en-US") ?? "-";
const costText = (cost: number[]): string => (cost.length === 0 ? "-" : `$${(sum(cost) / cost.length).toFixed(3)}`);
const passedText = (runs: ComparedRun[]): string => `${runs.filter((run) => run.pass).length} of ${runs.length}`;

export interface Side {
    label: string;
    /** In the order they ran. */
    runs: ComparedRun[];
}

const ofTask = ({ runs }: Side, task: string): ComparedRun[] => runs.filter((run) => run.task === task);

/** A figure of all tasks added up, for each round. The nth run of a task is its round n. */
function roundTotals(side: Side, tasks: string[], figureOf: Figure = turnsOf): number[] {
    const figures = tasks.map((task) => figureOf(ofTask(side, task)));
    const rounds = Math.min(...figures.map((ofOne) => ofOne.length));
    return Array.from({ length: rounds }, (_, n) => sum(figures.map((ofOne) => ofOne[n])));
}

/** What the runs of one label were installed from. More than one cannot be compared as one. */
const builds = ({ runs }: Side): number => groupBy(runs, (run) => JSON.stringify(run.framework)).size;

export type Decision = "keep" | "do not keep" | "not enough runs" | "not comparable";

/** The rule, applied. `why` is a sentence for the report. */
export function decide(baseline: Side, variant: Side): { decision: Decision; why: string } {
    const tasks = [...new Set([...baseline.runs, ...variant.runs].map((run) => run.task))].sort();
    for (const side of [baseline, variant]) {
        if (builds(side) > 1) {
            return { decision: "not comparable", why: `the runs of ${side.label} are of ${builds(side)} different installs` };
        }
    }
    const short = tasks.flatMap((task) =>
        [baseline, variant]
            .map((side) => ({ side, count: turnsOf(ofTask(side, task)).length }))
            .filter(({ count }) => count < RUNS)
            .map(({ side, count }) => `${side.label} has ${count} of ${RUNS} with turns on ${task}`),
    );
    if (tasks.length < TASKS) short.unshift(`${tasks.length} of ${TASKS} tasks were run`);
    if (short.length > 0) return { decision: "not enough runs", why: short.join("; ") };

    const won = tasks.filter(
        (task) => middle(turnsOf(ofTask(variant, task))) < middle(turnsOf(ofTask(baseline, task))),
    ).length;
    const [before, after] = [range(roundTotals(baseline, tasks)), range(roundTotals(variant, tasks))];
    const fewer = after.high < before.low;
    return {
        decision: fewer || won >= Math.ceil((tasks.length * WINS) / TASKS) ? "keep" : "do not keep",
        why:
            `it wins on ${won} of ${tasks.length} tasks, and a round takes ${rangeText(after)} turns against ` +
            `${rangeText(before)}, ` +
            (overlap(before, after) ? "ranges that overlap" : `ranges apart, with ${fewer ? "fewer" : "more"} turns`),
    };
}

const HEAD = [
    "Task", "Turns, baseline", "Turns, variant", "Ranges", "Tokens, baseline", "Tokens, variant",
    "Cost, baseline", "Cost, variant", "Passed, baseline", "Passed, variant",
];

function compare(baseline: Side, variant: Side): string[] {
    const tasks = [...new Set([...baseline.runs, ...variant.runs].map((run) => run.task))].sort();
    const sides = [baseline, variant];
    /** `valuesOf` gives a figure of one side: for each run of a task, or for each round. */
    const row = (
        name: string,
        valuesOf: (side: Side, figureOf: Figure) => number[],
        runsOf: (side: Side) => ComparedRun[],
    ): string =>
        `| ${[
            name,
            ...sides.map((side) => turnsText(valuesOf(side, turnsOf))),
            overlapText(valuesOf(baseline, turnsOf), valuesOf(variant, turnsOf)),
            ...sides.map((side) => tokensText(valuesOf(side, tokensOf))),
            ...sides.map((side) => costText(valuesOf(side, costOf))),
            ...sides.map((side) => passedText(runsOf(side))),
        ].join(" | ")} |`;

    const { decision, why } = decide(baseline, variant);
    const lines = [
        `### ${variant.label} against ${baseline.label}`,
        "",
        `| ${HEAD.join(" | ")} |`,
        `| ${HEAD.map(() => "---").join(" | ")} |`,
        ...tasks.map((task) =>
            row(task, (side, figureOf) => figureOf(ofTask(side, task)), (side) => ofTask(side, task)),
        ),
        row("**A whole round**", (side, figureOf) => roundTotals(side, tasks, figureOf), (side) => side.runs),
        "",
        `**${decision[0].toUpperCase()}${decision.slice(1)}:** ${why}.`,
        "",
    ];
    const failed = ({ runs }: Side): number => runs.filter((run) => !run.pass).length / runs.length;
    if (failed(variant) > failed(baseline)) {
        lines.push(
            "The variant failed more of its runs than the baseline. The rule does not look at that: read those runs first.",
            "",
        );
    }
    return lines;
}

/**
 * Markdown lines, or none when no variant was run beside its baseline. Runs
 * are compared within one series only: another day is another measurement.
 *
 * @param runs - The runs of one agent at one version with one model.
 * @param baselines - The baseline's label, by variant.
 */
export function variantReport(runs: ComparedRun[], baselines: Record<string, string>): string[] {
    const sections: string[] = [];
    for (const [series, ofSeries] of [...groupBy(runs, (run) => run.series ?? "")].sort()) {
        const sorted = [...ofSeries].sort((a, b) => (a.startedAt < b.startedAt ? -1 : a.startedAt > b.startedAt ? 1 : 0));
        const side = (label: string): Side => ({ label, runs: sorted.filter((run) => run.framework.label === label) });
        const tables = Object.entries(baselines)
            .map(([variant, baseline]) => ({ baseline: side(baseline), variant: side(variant) }))
            .filter(({ baseline, variant }) => baseline.runs.length > 0 && variant.runs.length > 0)
            .flatMap(({ baseline, variant }) => compare(baseline, variant));
        if (tables.length > 0) sections.push(series ? `Series \`${series}\`:` : "Runs of no series:", "", ...tables);
    }
    if (sections.length === 0) return [];
    return [
        "Variants against their baseline. Turns are listed run by run, in the order they ran; tokens are medians and " +
            "costs are means. A variant is kept if a whole round takes it fewer turns with ranges that do not overlap, " +
            `or if its median is lower on ${WINS} of ${TASKS} tasks. Both need ${RUNS} runs of each task.`,
        "",
        ...sections,
    ];
}
