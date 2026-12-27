// The order of a series, going on with it, and when it must not.

import assert from "node:assert/strict";
import { test } from "node:test";
import type { AgentOutcome } from "../agents.ts";
import { TEMPORARY_FILES, loadTasks, promptsId, toldTo } from "../tasks.ts";
import { type SeriesRun, remaining, repoFor, schedule, seriesConflict, unusable } from "../rounds.ts";

const FRAMEWORKS = ["base", "t1", "t2"];
const TASKS = ["a", "b", "c", "d", "e"];
const MODEL = "claude-sonnet-5-5";

const run = (framework: string, task: string, change: Partial<SeriesRun> = {}): SeriesRun => ({
    series: "s",
    task,
    framework: { label: framework, core: "4.6.0", source: "npm" },
    agent: { name: "claude", version: "2.1", model: MODEL },
    sandboxed: true,
    prompts: "aaaa",
    ...change,
});

test("every framework runs every task once a round, side by side, and the first place moves on", () => {
    const slots = schedule(FRAMEWORKS, TASKS, 5);
    assert.equal(slots.length, 75);
    assert.equal(new Set(slots.map((slot) => JSON.stringify(slot))).size, 75);
    assert.deepEqual(slots.slice(0, 6).map((slot) => `${slot.task} ${slot.framework}`), [
        "a base", "a t1", "a t2", "b t1", "b t2", "b base",
    ]);
    const first = slots.filter((_, n) => n % 3 === 0);
    for (const framework of FRAMEWORKS) {
        const times = first.filter((slot) => slot.framework === framework).length;
        assert.ok(times === 8 || times === 9, `${framework} is first ${times} times of 25`);
    }
});

test("a series goes on from what is recorded, wherever it stopped", () => {
    const slots = schedule(FRAMEWORKS, TASKS, 5);
    for (const done of [0, 1, 20, 74, 75]) {
        const recorded = slots.slice(0, done).map((slot) => run(slot.framework, slot.task));
        assert.deepEqual(remaining(slots, recorded), slots.slice(done));
    }
});

test("one round first, and the same series with five later, does each run once", () => {
    const first = schedule(FRAMEWORKS, TASKS, 1);
    const recorded = first.map((slot) => run(slot.framework, slot.task));
    const all = schedule(FRAMEWORKS, TASKS, 5);
    assert.deepEqual([...first, ...remaining(all, recorded)], all);
});

test("a change to any prompt changes what the runs record", () => {
    const tasks = [{ id: "a", prompt: "x" }, { id: "b", prompt: "y" }];
    assert.equal(promptsId(tasks), promptsId([...tasks].reverse()));
    assert.notEqual(promptsId(tasks), promptsId([tasks[0], { id: "b", prompt: "y." }]));
});

test("under Landlock every task ends with the same sentence, and nothing is added elsewhere", () => {
    for (const task of loadTasks()) {
        assert.equal(toldTo(task, "landlock"), `${task.prompt}\n\n${TEMPORARY_FILES}`);
        assert.equal(toldTo(task, "bubblewrap"), task.prompt);
        assert.equal(toldTo(task), task.prompt);
    }
});

test("what the runs record tells those with the sentence from those without, and leaves bubblewrap's as they were", () => {
    const tasks = [{ id: "a", prompt: "x" }, { id: "b", prompt: "y" }];
    // Of these prompts, before there was a sentence.
    const before = "8f43cdab";
    assert.equal(promptsId(tasks), before);
    assert.equal(promptsId(tasks, "bubblewrap"), before);
    assert.notEqual(promptsId(tasks, "landlock"), before);

    const now = {
        agent: "claude", version: "2.1", model: MODEL, sandbox: "landlock" as const, frameworks: [],
        prompts: promptsId(tasks, "landlock"),
    };
    const old = run("base", "a", { sandbox: "landlock", prompts: before });
    assert.match(seriesConflict([old], now)!, /temporary files/);
    assert.equal(seriesConflict([{ ...old, prompts: now.prompts }], now), undefined);
});

test("a series is refused another agent, model, sandbox or build", () => {
    const now = {
        agent: "claude", version: "2.1", model: MODEL, sandbox: "bubblewrap" as const, prompts: "aaaa",
        frameworks: [{ label: "base", core: "4.6.0", source: "npm", commit: undefined }],
    };
    assert.equal(seriesConflict([], now), undefined);
    assert.equal(seriesConflict([run("base", "a"), run("t9", "a")], now), undefined);
    assert.match(seriesConflict([run("base", "a")], { ...now, version: "2.2" })!, /2\.1.*2\.2/);
    assert.match(seriesConflict([run("base", "a")], { ...now, model: "claude-sonnet-5-6" })!, /model/);
    assert.match(seriesConflict([run("base", "a")], { ...now, sandbox: undefined })!, /sandbox/);
    // A run without the field is from when bubblewrap was the only one.
    assert.match(seriesConflict([run("base", "a")], { ...now, sandbox: "landlock" })!, /bubblewrap.*landlock/);
    const landlock = run("base", "a", { sandbox: "landlock" });
    assert.equal(seriesConflict([landlock], { ...now, sandbox: "landlock" }), undefined);
    assert.match(seriesConflict([landlock, run("t1", "a")], now)!, /landlock.*bubblewrap/);
    assert.match(seriesConflict([run("base", "a", { sandboxed: false })], now)!, /no sandbox/);
    assert.match(seriesConflict([run("base", "a")], { ...now, prompts: "bbbb" })!, /prompts/);
    assert.match(seriesConflict([run("base", "a", { prompts: undefined })], now)!, /prompts/);
    const rebuilt = run("base", "a", { framework: { label: "base", core: "4.6.0", source: "npm", commit: "abc" } });
    assert.match(seriesConflict([rebuilt], now)!, /^base was/);
});

test("a run the agent could not do does not count, and one out of time does", () => {
    const outcome = (change: Partial<AgentOutcome>): AgentOutcome => ({
        exitStatus: 0, timedOut: false, durationMs: 1, raw: "", model: MODEL,
        tokens: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0 },
        ...change,
    });
    assert.equal(unusable(outcome({}), MODEL), undefined);
    assert.equal(unusable(outcome({ model: `claude-haiku-5-5, ${MODEL}` }), MODEL), undefined);
    assert.equal(unusable(outcome({ timedOut: true, exitStatus: null, tokens: undefined }), MODEL), undefined);
    assert.match(unusable(outcome({ exitStatus: 1 }), MODEL)!, /exited with 1/);
    assert.match(unusable(outcome({ tokens: undefined }), MODEL)!, /no use/);
    assert.match(unusable(outcome({ tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } }), MODEL)!, /no use/);
    assert.match(unusable(outcome({ model: "claude-sonnet-5-6" }), MODEL)!, /was claude-sonnet-5-6/);
});

test("a checkout is given to one label, or to all without their own", () => {
    const repos = ["../expressots", "t3=../t3"];
    assert.equal(repoFor("t3", repos), "../t3");
    assert.equal(repoFor("t4", repos), "../expressots");
    assert.equal(repoFor("t4", ["t3=../t3"]), undefined);
});
