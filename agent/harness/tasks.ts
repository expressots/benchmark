// A task: a prompt, files that put one mistake into the starting project,
// and a check the agent never sees.

import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { ROOT, readJson } from "./lib.ts";
import type { Sandbox } from "./sandbox.ts";

export interface Task {
    id: string;
    family: string;
    title: string;
    /** What the agent is told. Nothing else about the task reaches it, and `toldTo` adds nothing about it. */
    prompt: string;
    /**
     * How the finished project is started for the check. `dev` runs the
     * TypeScript directly with tsx, as `expressots dev` does. `build`
     * compiles with tsc and runs the output, as production does. The two
     * differ: only tsc records the types decorators read.
     */
    modes: Array<"dev" | "build">;
    /**
     * Environment the application is started with for the check, such as a
     * secret the prompt says to read. The agent is told the name, never the
     * value.
     */
    env?: Record<string, string>;
    dir: string;
}

/**
 * True under Landlock only: bubblewrap gives the agent a /tmp of its own.
 * Without it, which run loses a turn to a refused /tmp is chance.
 */
export const TEMPORARY_FILES = "Temporary files go in $TMPDIR; /tmp is not writable.";

/** All an agent is told: the task's prompt, and what is particular to its confinement. */
export function toldTo({ prompt }: Pick<Task, "prompt">, sandbox?: Sandbox): string {
    return sandbox === "landlock" ? `${prompt}\n\n${TEMPORARY_FILES}` : prompt;
}

/**
 * Names what the agent is told in every task together. A run records it, so
 * that runs from before and after a change to any prompt, or to what
 * `toldTo` adds, are told apart. Runs from before 27 December 2026 have
 * none: they had the prompts of that time.
 */
export function promptsId(tasks: Array<Pick<Task, "id" | "prompt">> = loadTasks(), sandbox?: Sandbox): string {
    const texts = tasks.map((task) => [task.id, toldTo(task, sandbox)]).sort(([a], [b]) => (a < b ? -1 : 1));
    return createHash("sha256").update(JSON.stringify(texts)).digest("hex").slice(0, 8);
}

export function loadTasks(filter?: string): Task[] {
    const root = path.join(ROOT, "tasks");
    const tasks = fs
        .readdirSync(root)
        .filter((name) => fs.existsSync(path.join(root, name, "task.json")))
        .sort()
        .map((name) => ({ ...readJson<Omit<Task, "dir" | "id">>(path.join(root, name, "task.json")), id: name, dir: path.join(root, name) }));
    if (!filter || filter === "all") return tasks;
    const wanted = filter.split(",");
    const chosen = tasks.filter((task) => wanted.includes(task.id) || wanted.includes(task.family));
    if (chosen.length === 0) throw new Error(`No task matches "${filter}". Known: ${tasks.map((t) => t.id).join(", ")}`);
    return chosen;
}
