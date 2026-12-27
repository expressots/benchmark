// Comparing frameworks with Express, on made-up runs.

import assert from "node:assert/strict";
import { test } from "node:test";
import type { ComparedRun } from "../variants.ts";
import { versusReport } from "../versus.ts";

const TASKS = ["a", "b", "c", "d", "e"];

/** Five rounds of one framework: `tokens` for each task. */
const made = (label: string, tokens: number[], series: string | undefined = "gate"): ComparedRun[] =>
    tokens.flatMap((count, task) =>
        Array.from({ length: 5 }, (_, round) => ({
            task: TASKS[task],
            framework: { label },
            series,
            startedAt: `2030010${round + 1}T00000${task}Z`,
            pass: true,
            turns: count / 100,
            tokens: { input: 0, output: count / 2, cacheRead: count / 2, cacheWrite: 0 },
            costUsd: 0.1,
        })),
    );
const EXPRESS = made("express-5.2", [1000, 1000, 1000, 1000, 1000]);
const report = (...runs: ComparedRun[][]): string => versusReport(runs.flat()).join("\n");

test("medians, runs and percent against Express are stated for each framework", () => {
    const text = report(EXPRESS, made("expressots-5.0", [1200, 1200, 1200, 1200, 1200]), made("hono-5.0", [900, 900, 900, 900, 900]));
    assert.match(text, /\| express-5\.2 \| 25 \| 25 \| 10 \| 1,000 \| - \| 50 \| 5,000 \| - \| \$0\.100 \|/);
    assert.match(text, /\| expressots-5\.0 \| 25 \| 25 \| 12 \| 1,200 \| \+20\.0% \| 60 \| 6,000 \| \+20\.0% \|/);
    assert.match(text, /\| hono-5\.0 \| 25 \| 25 \| 9 \| 900 \| −10\.0% \|/);
    assert.match(text, /goal of at most \+25% is met\./);
    assert.doesNotMatch(text, /Read with care/);
});

test("the goal is met at exactly 25%, not above it, and a split between the two figures is said", () => {
    const goal = (tokens: number[]) => /goal of at most \+25% is (.*)\./.exec(report(EXPRESS, made("expressots-5.0", tokens)))?.[1];
    assert.equal(goal([1250, 1250, 1250, 1250, 1250]), "met");
    assert.equal(goal([1260, 1260, 1260, 1260, 1260]), "not met");
    assert.equal(goal([1200, 1200, 1200, 1200, 3000]), "met by one of the two figures only");
});

test("missing, failed and timed-out runs are said", () => {
    const [first, second, ...rest] = made("expressots-5.0", [1200, 1200, 1200, 1200, 1200]);
    const text = report(EXPRESS.slice(1), [
        { ...first, pass: false, tokens: undefined, turns: undefined },
        { ...second, pass: false },
        ...rest,
    ]);
    assert.match(text, /not have the same number of runs/);
    assert.match(text, /1 of expressots-5\.0's runs have no tokens/);
    assert.match(text, /2 of expressots-5\.0's runs failed/);
});

test("runs of no series, and a series without Express or with nothing beside it, are not compared", () => {
    const v5 = [1200, 1200, 1200, 1200, 1200];
    assert.equal(report(EXPRESS), "");
    assert.equal(report(made("expressots-5.0", v5), made("hono-5.0", v5)), "");
    assert.equal(report(EXPRESS, made("expressots-5.0", v5, "another")), "");
});
