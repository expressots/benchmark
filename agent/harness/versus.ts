// The part of the report that compares frameworks with Express, for the
// series that ran them beside it.
//
// The gate of ExpressoTS 5.0 is read from it: over the five build tasks, at
// most 25% more tokens than on Express.

import { groupBy, median } from "./lib.ts";
import type { ComparedRun } from "./variants.ts";

const BASELINE = "express-5.2";
/** Percent more tokens than Express that ExpressoTS 5.0 may need. */
const GOAL = 25;
const GATED = /^expressots-/;
const TASKS = 5;

const sum = (values: number[]): number => values.reduce((a, b) => a + b, 0);
const defined = (values: Array<number | undefined>): number[] =>
    values.filter((value): value is number => value !== undefined);
const tokensOf = ({ tokens }: ComparedRun): number | undefined => tokens && sum(Object.values(tokens));
const turnsOf = ({ turns }: ComparedRun): number | undefined => turns;
type Figure = (run: ComparedRun) => number | undefined;

/** A figure of all tasks added up, for each round that has it for every task. The nth run of a task is its round n. */
function roundTotals(runs: ComparedRun[], tasks: string[], figureOf: Figure): number[] {
    const byTask = tasks.map((task) => runs.filter((run) => run.task === task).map(figureOf));
    const rounds = Math.min(...byTask.map((figures) => figures.length));
    return Array.from({ length: rounds }, (_, n) => defined(byTask.map((figures) => figures[n])))
        .filter((round) => round.length === tasks.length)
        .map(sum);
}

const show = (value: number | undefined): string => value?.toLocaleString("en-US") ?? "-";
const more = (value: number | undefined, baseline: number | undefined): number | undefined =>
    value === undefined || !baseline ? undefined : (value / baseline - 1) * 100;
const percent = (value: number | undefined): string =>
    value === undefined ? "-" : `${value < 0 ? "−" : "+"}${Math.abs(value).toFixed(1)}%`;

function compare(series: string, runs: ComparedRun[]): string[] {
    const tasks = [...new Set(runs.map((run) => run.task))].sort();
    const byLabel = groupBy(runs, (run) => run.framework.label);
    const labels = [BASELINE, ...[...byLabel.keys()].filter((label) => label !== BASELINE).sort()];
    const sides = labels.map((label) => {
        const own = byLabel.get(label)!;
        return {
            label,
            runs: own,
            turns: median(defined(own.map(turnsOf))),
            tokens: median(defined(own.map(tokensOf))),
            roundTurns: median(roundTotals(own, tasks, turnsOf)),
            roundTokens: median(roundTotals(own, tasks, tokensOf)),
            cost: defined(own.map((run) => run.costUsd)),
        };
    });
    const express = sides[0];

    const lines = [
        `Series \`${series}\`:`,
        "",
        "| Framework | Runs | Passed | Turns | Tokens | Tokens against Express | Turns, whole round | Tokens, whole round | Whole round against Express | Cost per run |",
        "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
        ...sides.map(
            (side) =>
                `| ${[
                    side.label,
                    side.runs.length,
                    side.runs.filter((run) => run.pass).length,
                    show(side.turns),
                    show(side.tokens),
                    side === express ? "-" : percent(more(side.tokens, express.tokens)),
                    show(side.roundTurns),
                    show(side.roundTokens),
                    side === express ? "-" : percent(more(side.roundTokens, express.roundTokens)),
                    side.cost.length ? `$${(sum(side.cost) / side.cost.length).toFixed(3)}` : "-",
                ].join(" | ")} |`,
        ),
        "",
        `| Median tokens | ${labels.join(" | ")} |`,
        `| --- | ${labels.map(() => "---").join(" | ")} |`,
        ...tasks.map((task) => {
            const medians = sides.map((side) =>
                median(defined(side.runs.filter((run) => run.task === task).map(tokensOf))),
            );
            return `| ${[
                task,
                ...medians.map((value, n) =>
                    n === 0 || value === undefined ? show(value) : `${show(value)} (${percent(more(value, medians[0]))})`,
                ),
            ].join(" | ")} |`;
        }),
        "",
    ];

    const warnings = [
        ...(tasks.length < TASKS ? [`only ${tasks.length} of ${TASKS} tasks were run`] : []),
        ...(new Set(labels.flatMap((label) => tasks.map((task) =>
            byLabel.get(label)!.filter((run) => run.task === task).length))).size > 1
            ? ["the frameworks do not have the same number of runs of each task, so the series is not complete"]
            : []),
        ...sides.flatMap((side) => {
            const without = side.runs.filter((run) => tokensOf(run) === undefined).length;
            return without ? [`${without} of ${side.label}'s runs have no tokens (out of time) and are in no figure`] : [];
        }),
        ...sides.flatMap((side) => {
            const failed = side.runs.filter((run) => !run.pass).length;
            return failed ? [`${failed} of ${side.label}'s runs failed, and their tokens are counted`] : [];
        }),
    ];
    for (const side of sides.filter(({ label }) => GATED.test(label))) {
        const [run, round] = [more(side.tokens, express.tokens), more(side.roundTokens, express.roundTokens)];
        if (run === undefined || round === undefined) continue;
        const met = [run, round].filter((value) => value <= GOAL).length;
        lines.push(
            `**${side.label} against Express:** ${percent(run)} tokens in the median run, ${percent(round)} over a whole round ` +
                `of the tasks. The goal of at most +${GOAL}% is ` +
                `${met === 2 ? "met" : met === 0 ? "not met" : "met by one of the two figures only"}.`,
            "",
        );
    }
    if (warnings.length > 0) lines.push(`Read with care: ${warnings.join("; ")}.`, "");
    return lines;
}

/**
 * Markdown lines, or none when no series ran another framework beside Express.
 *
 * @param runs - The runs of one agent at one version with one model.
 */
export function versusReport(runs: ComparedRun[]): string[] {
    const sections: string[] = [];
    for (const [series, ofSeries] of [...groupBy(runs, (run) => run.series ?? "")].sort()) {
        const labels = new Set(ofSeries.map((run) => run.framework.label));
        if (!series || !labels.has(BASELINE) || labels.size < 2) continue;
        sections.push(...compare(series, [...ofSeries].sort((a, b) => (a.startedAt < b.startedAt ? -1 : 1))));
    }
    if (sections.length === 0) return [];
    return [
        "Frameworks against Express, within one series. Turns and tokens are medians over the runs. A whole round is " +
            "all tasks once, added up, and its figure is the median over the rounds. Cost is the mean.",
        "",
        ...sections,
    ];
}
