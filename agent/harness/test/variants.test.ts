// Comparing variants with their baseline, on made-up runs.

import assert from "node:assert/strict";
import { test } from "node:test";
import { type ComparedRun, decide, variantReport } from "../variants.ts";

const TASKS = ["a", "b", "c", "d", "e"];
const BASELINE = "base";
const VARIANT = "variant";

/** Runs of one label: `turns[task][round]`, `undefined` for a run out of time. */
function made(label: string, turns: Array<Array<number | undefined>>, extra: Partial<ComparedRun> = {}): ComparedRun[] {
    return turns.flatMap((ofTask, task) =>
        ofTask.map((count, round) => ({
            task: TASKS[task],
            framework: { label, core: "1.0.0" },
            startedAt: `2030010${round + 1}T00000${task}Z`,
            pass: count !== undefined,
            turns: count,
            tokens: count === undefined ? undefined : { input: 0, output: 100 * count, cacheRead: 900 * count, cacheWrite: 0 },
            costUsd: count === undefined ? undefined : count / 100,
            ...extra,
        })),
    );
}

const same = (perTask: number[], rounds = 5): number[][] => perTask.map((turns) => Array(rounds).fill(turns));
const apply = (baseline: Array<Array<number | undefined>>, variant: Array<Array<number | undefined>>) =>
    decide({ label: BASELINE, runs: made(BASELINE, baseline) }, { label: VARIANT, runs: made(VARIANT, variant) });

test("four wins of five keep a variant, whatever the rounds add up to", () => {
    const { decision, why } = apply(same([8, 8, 8, 8, 4]), same([7, 7, 7, 7, 9]));
    assert.equal(decision, "keep");
    assert.match(why, /wins on 4 of 5 tasks, and a round takes 37 turns against 36, ranges apart, with more turns/);
});

test("three wins with overlapping rounds do not, and a tie is not a win", () => {
    const { decision, why } = apply(
        [[8, 9, 8, 9, 8], ...same([8, 8, 8, 8])],
        [[7, 9, 7, 9, 7], ...same([7, 7, 8, 9])],
    );
    assert.equal(decision, "do not keep");
    assert.match(why, /wins on 3 of 5 tasks, and a round takes 38–40 turns against 40–41, ranges that overlap/);
});

test("rounds apart with fewer turns keep a variant that wins on one task", () => {
    assert.equal(apply(same([12, 8, 8, 8, 8]), same([7, 8, 8, 8, 8])).decision, "keep");
});

test("rounds apart with more turns do not keep it", () => {
    const { decision, why } = apply(same([7, 8, 8, 8, 8]), same([12, 8, 8, 8, 8]));
    assert.equal(decision, "do not keep");
    assert.match(why, /ranges apart, with more turns/);
});

test("the median decides a task, not the mean", () => {
    // Four tasks: 6 against 7 by median, though one long run makes the mean higher.
    const { decision } = apply(same([7, 7, 7, 7, 7]), [...Array(4).fill([6, 6, 6, 6, 30]), [7, 7, 7, 7, 7]]);
    assert.equal(decision, "keep");
});

test("four runs, a missing task or a run without turns are not enough", () => {
    const full = same([8, 8, 8, 8, 8]);
    assert.deepEqual(apply(full, [[7, 7, 7, 7], ...same([7, 7, 7, 7])]), {
        decision: "not enough runs",
        why: "variant has 4 of 5 with turns on a",
    });
    assert.match(apply(same([8, 8, 8, 8]), same([7, 7, 7, 7])).why, /^4 of 5 tasks were run$/);
    assert.match(apply(full, same([7, 7, 7, 7])).why, /variant has 0 of 5 with turns on e/);
    assert.match(apply([[8, 8, undefined, 8, 8], ...same([8, 8, 8, 8])], full).why, /base has 4 of 5 with turns on a/);
});

test("runs of two installs under one label are not compared", () => {
    const variant = made(VARIANT, same([7, 7, 7, 7, 7]));
    variant[3].framework = { label: VARIANT, core: "1.0.0", commit: "abc" };
    const { decision } = decide({ label: BASELINE, runs: made(BASELINE, same([8, 8, 8, 8, 8])) }, { label: VARIANT, runs: variant });
    assert.equal(decision, "not comparable");
});

test("the report lists each run, the ranges, tokens, cost and the decision", () => {
    const runs = [
        ...made(BASELINE, [[8, 9, 8, 10, 8], ...same([5, 5, 5, 5])]),
        ...made(VARIANT, [[6, 7, 6, 7, 6], ...same([5, 5, 5, 6])]),
    ].reverse();
    const lines = variantReport(runs, { [VARIANT]: BASELINE });
    assert.ok(
        lines.includes(
            "| a | 8, 9, 8, 10, 8 (8–10, median 8) | 6, 7, 6, 7, 6 (6–7, median 6) | apart, fewer " +
                "| 8,000 | 6,000 | $0.086 | $0.064 | 5 of 5 | 5 of 5 |",
        ),
        lines.join("\n"),
    );
    assert.ok(lines.includes("| b | 5, 5, 5, 5, 5 (5, median 5) | 5, 5, 5, 5, 5 (5, median 5) | overlap | 5,000 | 5,000 | $0.050 | $0.050 | 5 of 5 | 5 of 5 |"));
    assert.ok(
        lines.includes(
            "| **A whole round** | 28, 29, 28, 30, 28 (28–30, median 28) | 27, 28, 27, 28, 27 (27–28, median 27) | overlap " +
                "| 28,000 | 27,000 | $0.286 | $0.274 | 25 of 25 | 25 of 25 |",
        ),
        lines.join("\n"),
    );
    assert.ok(
        lines.includes("**Do not keep:** it wins on 1 of 5 tasks, and a round takes 27–28 turns against 28–30, ranges that overlap."),
    );
});

test("a variant that fails more runs is flagged, and the rule stays as it is", () => {
    const variant = made(VARIANT, same([7, 7, 7, 7, 7]));
    variant[0].pass = false;
    const lines = variantReport([...made(BASELINE, same([8, 8, 8, 8, 8])), ...variant], { [VARIANT]: BASELINE });
    assert.ok(lines.some((line) => line.startsWith("**Keep:**")));
    assert.ok(lines.some((line) => line.startsWith("The variant failed more")));
});

test("series are compared apart, and nothing is said without both sides", () => {
    const runs = [
        ...made(BASELINE, same([8, 8, 8, 8, 8]), { series: "one" }),
        ...made(VARIANT, same([7, 7, 7, 7, 7]), { series: "two" }),
    ];
    assert.deepEqual(variantReport(runs, { [VARIANT]: BASELINE }), []);
    const both = variantReport([...runs, ...made(BASELINE, same([8, 8, 8, 8, 8], 2), { series: "two" })], { [VARIANT]: BASELINE });
    assert.ok(both.includes("Series `two`:"));
    assert.ok(!both.includes("Series `one`:"));
    assert.ok(both.some((line) => line.startsWith("**Not enough runs:** base has 2 of 5")));
});
